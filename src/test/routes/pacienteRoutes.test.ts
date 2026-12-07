import express, { type Request, type Response } from 'express'
import request from 'supertest'
import { exigeTitularPaciente } from '../../auth/middlewares/authMiddlewares.js'
import { Role } from '../../auth/roles.js'
import { AppDataSource } from '../../data-source.js'
import { consultaPorPaciente, exibeTodosPacientes } from '../../pacientes/pacienteController.js'
import { Paciente } from '../../pacientes/pacienteEntity.js'
import { pacienteRouter } from '../../pacientes/pacienteRoutes.js'

jest.mock('../../data-source.js', () => ({
  AppDataSource: {
    getRepository: jest.fn(),
    manager: { save: jest.fn(), delete: jest.fn() }
  }
}))
jest.mock('../../auth/tokens.js', () => ({}))
jest.mock('../../config/multer.js', () => ({}))
jest.mock('../../pacientes/PacienteImagemController.js', () => ({
  criaImagem: jest.fn(),
  destroiImagem: jest.fn(),
  listaImagemPaciente: jest.fn()
}))
jest.mock('cep-promise', () => jest.fn(async (cep: string) => ({ cep })))
jest.mock('../../utils/senhaUtils.js', () => ({
  encryptPassword: jest.fn(() => 'credencial-cifrada-ficticia')
}))

const getRepository = jest.mocked(AppDataSource.getRepository)
const salvar = jest.mocked(AppDataSource.manager.save)
const excluir = jest.mocked(AppDataSource.manager.delete)

beforeEach(() => {
  jest.clearAllMocks()
})

test('o POST de cadastro define o papel e o estado de ativação no servidor', async () => {
  const findOne = jest.fn().mockResolvedValue(null)
  getRepository.mockReturnValue({ findOne } as unknown as ReturnType<typeof AppDataSource.getRepository>)
  const app = express()
  app.use(express.json())
  app.use('/paciente', pacienteRouter)

  const cadastro = {
    cpf: '12345678909',
    nome: 'Paciente Teste',
    email: 'paciente@example.test',
    senha: 'SenhaTeste1!',
    telefone: '11987654321',
    possuiPlanoSaude: false,
    endereco: { cep: '01234567', rua: 'Rua Teste', estado: 'SP', numero: 10, complemento: 'Casa' }
  }

  const resposta = await request(app).post('/paciente')
    .send({ ...cadastro, role: 'PAPEL_FICTICIO' })
    .expect(202)

  const gravacao = salvar.mock.calls.find(([entidade]) => entidade === Paciente)
  expect(gravacao?.[1]).toMatchObject({
    nome: cadastro.nome,
    role: Role.paciente,
    estaAtivo: true
  })
  expect(resposta.body).toEqual({
    nome: cadastro.nome,
    email: cadastro.email,
    telefone: cadastro.telefone,
    possuiPlanoSaude: false,
    estaAtivo: true,
    role: Role.paciente,
    endereco: { ...cadastro.endereco }
  })
})

test('a busca retorna apenas o identificador e o nome do titular', async () => {
  const registro = {
    id: 'titular-ficticio',
    nome: 'Paciente Teste',
    cpf: 'cpf-ficticio',
    senha: 'credencial-ficticia',
    historico: 'historico-ficticio'
  }
  const find = jest.fn().mockResolvedValue([registro])
  getRepository.mockReturnValue({ find } as unknown as ReturnType<typeof AppDataSource.getRepository>)
  const req = { userId: registro.id, query: { userInput: registro.nome } } as unknown as Request
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response

  await consultaPorPaciente(req, res)

  expect(find).toHaveBeenCalledWith({
    where: { id: registro.id, nome: registro.nome },
    select: { id: true, nome: true }
  })
  expect(res.status).toHaveBeenCalledWith(200)
  expect(res.json).toHaveBeenCalledWith([{ id: registro.id, nome: registro.nome }])
})

test('a autorização só repassa a exclusão ao titular do cadastro', () => {
  const id = 'titular-ficticio'
  const res = { status: jest.fn().mockReturnThis(), json: jest.fn() } as unknown as Response
  const proximo = jest.fn(() => { void excluir(Paciente, { id }) })

  exigeTitularPaciente({ userId: 'outro-paciente-ficticio', params: { id } } as Request, res, proximo)
  expect(res.status).toHaveBeenCalledWith(403)
  expect(proximo).not.toHaveBeenCalled()
  expect(excluir).not.toHaveBeenCalled()

  exigeTitularPaciente({ userId: id, params: { id } } as Request, res, proximo)
  expect(proximo).toHaveBeenCalledTimes(1)
  expect(excluir).toHaveBeenCalledWith(Paciente, { id })
})

test('a listagem usa a identidade da sessão e projeta apenas os campos do perfil', async () => {
  const registro = {
    id: 'titular-ficticio',
    nome: 'Paciente Teste',
    email: 'paciente@example.test',
    telefone: '11987654321',
    possuiPlanoSaude: false,
    planosSaude: [],
    estaAtivo: true,
    role: Role.paciente,
    cpf: 'cpf-ficticio',
    senha: 'credencial-ficticia',
    historico: 'historico-ficticio',
    imagem: { url: 'caminho-interno-ficticio' }
  }
  const findOne = jest.fn().mockResolvedValue(registro)
  getRepository.mockReturnValue({ findOne } as unknown as ReturnType<typeof AppDataSource.getRepository>)
  const req = { userId: registro.id } as Request
  const res = { json: jest.fn() } as unknown as Response

  await exibeTodosPacientes(req, res)

  expect(findOne).toHaveBeenCalledWith({ where: { id: registro.id } })
  expect(res.json).toHaveBeenCalledWith([{
    id: registro.id,
    nome: registro.nome,
    email: registro.email,
    telefone: registro.telefone,
    possuiPlanoSaude: false,
    planosSaude: [],
    estaAtivo: true,
    role: Role.paciente
  }])
})
