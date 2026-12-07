import { Router } from 'express'
import { exigeTitularPaciente, verificaTokenJWT } from '../auth/middlewares/authMiddlewares.js'

import multer from 'multer'
import { Role } from '../auth/roles.js'
import multerConfig from '../config/multer.js'
import { criaImagem, destroiImagem, listaImagemPaciente } from './PacienteImagemController.js'
import {
  atualizarEnderecoPaciente,
  consultaPorPaciente,
  atualizarPaciente,
  criarPaciente,
  desativaPaciente,
  exibeTodosPacientes,
  lerPaciente,
  listaConsultasPaciente,
} from './pacienteController.js'

const upload = multer(multerConfig)

export const pacienteRouter = Router()

pacienteRouter.get('/', verificaTokenJWT(Role.paciente), exibeTodosPacientes)
pacienteRouter.get('/consulta-por-paciente', verificaTokenJWT(Role.paciente), consultaPorPaciente)
pacienteRouter.post('/', criarPaciente)
pacienteRouter.get('/:id', verificaTokenJWT(Role.paciente), exigeTitularPaciente, lerPaciente)
pacienteRouter.get('/:id/consultas', verificaTokenJWT(Role.paciente), exigeTitularPaciente, listaConsultasPaciente)
pacienteRouter.put('/:id', verificaTokenJWT(Role.paciente), exigeTitularPaciente, atualizarPaciente)
pacienteRouter.delete(
  '/:id',
  verificaTokenJWT(Role.paciente),
  exigeTitularPaciente,
  desativaPaciente
)
pacienteRouter.patch(
  '/:id',
  verificaTokenJWT(Role.paciente),
  exigeTitularPaciente,
  atualizarEnderecoPaciente
)

pacienteRouter.post(
  '/:id/images',
  upload.single('file'),
  criaImagem
)

pacienteRouter.get(
  '/:id/images',
  upload.single('file'),
  listaImagemPaciente
)

pacienteRouter.delete(
  '/:id/images',
  verificaTokenJWT(Role.paciente),
  destroiImagem
)

export default (app) => {
  app.use('/paciente', pacienteRouter)
}
