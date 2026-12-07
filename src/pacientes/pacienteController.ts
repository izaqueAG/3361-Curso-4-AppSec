// import { type Request, type Response } from 'express'
import { Request, Response } from 'express';
import { Paciente } from './pacienteEntity.js'
import { AppDataSource } from '../data-source.js'
import { Endereco } from '../enderecos/enderecoEntity.js'
import { CPFValido } from './validacaoCPF.js'
import { mapeiaPlano } from '../utils/planoSaudeUtils.js'
import { Consulta } from '../consultas/consultaEntity.js'
import { AppError, Status } from '../error/ErrorHandler.js'
import { encryptPassword } from '../utils/senhaUtils.js'
import { pacienteSchema } from './pacienteYupSchema.js';
import { sanitizacaoPaciente } from './pacienteSanitizations.js'

const perfilPaciente = ({
  id, nome, email, telefone, possuiPlanoSaude, planosSaude, estaAtivo, role, endereco
}: Paciente) => ({
  id,
  nome,
  email,
  telefone,
  possuiPlanoSaude,
  planosSaude,
  estaAtivo,
  role,
  endereco: endereco && {
    cep: endereco.cep,
    rua: endereco.rua,
    numero: endereco.numero,
    estado: endereco.estado,
    complemento: endereco.complemento
  }
})

export const consultaPorPaciente = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { userId } = req
  const { userInput } = req.query
  if (!userId) {
    res.sendStatus(Status.FORBIDDEN)
    return
  }
  if (typeof userInput !== 'string' || userInput.trim() === '') {
    res.status(Status.BAD_REQUEST).json({ message: 'Informe o nome do paciente.' })
    return
  }
  try {
    const listaPacientes = await AppDataSource.getRepository(Paciente).find({
      where: { id: userId, nome: userInput },
      select: { id: true, nome: true }
    })
    if (listaPacientes.length === 0) {
      res.status(404).json('Paciente não encontrado!');
    } else {
      res.status(200).json(listaPacientes.map(({ id, nome }) => ({ id, nome })))
    }
  } catch (error) {
    console.log(error)
    res.status(500).json({ message: 'Erro interno do servidor' });
  }
}


export const criarPaciente = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const pacienteData = req.body

    const pacienteSanitizado: Paciente = sanitizacaoPaciente(pacienteData)
    await pacienteSchema.validate(pacienteSanitizado);

    let {
      cpf,
      nome,
      email,
      senha,
      possuiPlanoSaude,
      endereco,
      telefone,
      planosSaude
    } = pacienteSanitizado

    if (!CPFValido(cpf)) {
      throw new AppError('CPF Inválido!')
    }

    const existePacienteComCPF = await AppDataSource.getRepository(Paciente).findOne({
      where: { cpf }
    })
    if (existePacienteComCPF != null) {
      res.status(409).json({ message: 'Já existe um paciente com esse CPF!' })
      return
    }

    if (possuiPlanoSaude === true && planosSaude !== undefined) {
      // transforma array de numbers em array de strings com os nomes dos planos definidos no enum correspondente
      planosSaude = mapeiaPlano(planosSaude)
    }

    const senhaCriptografada = encryptPassword(senha)
    const paciente = new Paciente(
      cpf,
      nome,
      email,
      senhaCriptografada,
      telefone,
      planosSaude,
      true,
      undefined,
      undefined,
      undefined
    )
    paciente.possuiPlanoSaude = possuiPlanoSaude
    const enderecoPaciente = new Endereco()

    if (endereco !== undefined) {
      enderecoPaciente.cep = endereco.cep
      enderecoPaciente.rua = endereco.rua
      enderecoPaciente.estado = endereco.estado
      enderecoPaciente.numero = endereco.numero
      enderecoPaciente.complemento = endereco.complemento

      paciente.endereco = enderecoPaciente

      await AppDataSource.manager.save(Endereco, enderecoPaciente)
    }

    await AppDataSource.manager.save(Paciente, paciente)

    res.status(202).json(perfilPaciente(paciente))
  } catch (error) {
    if (error.name === 'ValidationError') {
      res.status(400).json({ message: 'Cadastro inválido. Revise os campos informados.' })
    } else if (error instanceof AppError) {
      res.status(error.getStatusCode()).json({ message: error.getMessage() })
    } else {
      console.error(error)
      res.status(502).json({ message: 'Paciente não foi criado.' })
    }
  }
}

export const exibeTodosPacientes = async (
  req: Request,
  res: Response
): Promise<void> => {
  if (!req.userId) {
    res.sendStatus(Status.FORBIDDEN)
    return
  }
  const paciente = await AppDataSource.getRepository(Paciente).findOne({
    where: { id: req.userId }
  })
  res.json(paciente ? [perfilPaciente(paciente)] : [])
}

export const lerPaciente = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { id } = req.params
  const paciente = await AppDataSource.manager.findOne(Paciente, {
    where: { id },
    relations: {
      endereco: true
    }
  })

  if (paciente === null) {
    res.status(404).json('Paciente não encontrado!')
  } else {
    res.status(200).json(perfilPaciente(paciente))
  }
}

export const listaConsultasPaciente = async (
  req: Request,
  res: Response
): Promise<Response> => {
  const { id } = req.params
  const paciente = await AppDataSource.manager.findOne(Paciente, {
    where: { id }
  })
  if (paciente == null) {
    throw new AppError('Paciente não encontrado!', Status.NOT_FOUND)
  }
  const consultas = await AppDataSource.manager.find(Consulta, {
    where: { paciente: { id: paciente.id } }
  })

  const consultadasTratadas = consultas.map((consulta) => {
    return {
      id: consulta.id,
      data: consulta.data,
      desejaLembrete: consulta.desejaLembrete,
      lembretes: consulta.lembretes,
      especialista: consulta.especialista && {
        id: consulta.especialista.id,
        nome: consulta.especialista.nome,
        especialidade: consulta.especialista.especialidade
      }
    }
  })

  return res.json(consultadasTratadas)
}

// update
export const atualizarPaciente = async (
  req: Request,
  res: Response
): Promise<void> => {
  let {
    nome,
    email,
    telefone,
    possuiPlanoSaude,
    planosSaude,
    cpf
  } = req.body

  const { id } = req.params

  if (typeof cpf !== 'string' || !CPFValido(cpf)) {
    throw new AppError('CPF Inválido!', Status.BAD_REQUEST)
  }

  if (possuiPlanoSaude === true && planosSaude !== undefined) {
    // transforma array de numbers em array de strings com os nomes dos planos definidos no enum correspondente
    planosSaude = mapeiaPlano(planosSaude)
  }

  try {
    const paciente = await AppDataSource.manager.findOne(Paciente, {
      where: { id },
      relations: ['endereco']
    })

    if (paciente === null) {
      res.status(404).json('Paciente não encontrado!')
    } else {
      paciente.cpf = cpf
      paciente.nome = nome
      paciente.email = email
      paciente.possuiPlanoSaude = possuiPlanoSaude
      paciente.telefone = telefone
      paciente.planosSaude = planosSaude
      await AppDataSource.manager.save(Paciente, paciente)
      res.status(200).json(perfilPaciente(paciente))
    }
  } catch (error) {
    console.error(error)
    res.status(502).json('Paciente não foi atualizado!')
  }
}

export const atualizarEnderecoPaciente = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { id } = req.params
  const { cep, rua, numero, estado, complemento } = req.body
  const paciente = await AppDataSource.manager.findOne(Paciente, {
    where: { id },
    relations: ['endereco']
  })

  if (paciente === null) {
    res.status(404).json('Paciente não encontrado!')
  } else {
    if (paciente.endereco === null) {
      const endereco = new Endereco()
      endereco.cep = cep
      endereco.rua = rua
      endereco.estado = estado
      endereco.numero = numero
      endereco.complemento = complemento

      paciente.endereco = endereco

      await AppDataSource.manager.save(Endereco, endereco)
    } else {
      paciente.endereco.cep = cep
      paciente.endereco.rua = rua
      paciente.endereco.estado = estado
      paciente.endereco.numero = numero
      paciente.endereco.complemento = complemento
    }

    await AppDataSource.manager.save(Paciente, paciente)

    res.status(200).json(perfilPaciente(paciente))
  }
}

// Não deleta o paciente, fica inativo
export const desativaPaciente = async (
  req: Request,
  res: Response
): Promise<void> => {
  const { id } = req.params
  const paciente = await AppDataSource.manager.findOne(Paciente, {
    where: { id }
  })

  if (paciente === null) {
    res.status(404).json('Paciente não encontrado!')
  } else {
    paciente.estaAtivo = false
    // await AppDataSource.manager.save(Paciente, paciente)

    //! Caso deseje deletar o paciente, basta descomentar a linha abaixo
    await AppDataSource.manager.delete(Paciente, { id: paciente.id })
    res.json({
      message: 'Paciente desativado!'
    })
  }
}
