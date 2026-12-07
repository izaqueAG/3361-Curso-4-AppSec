export function sanitizacaoPaciente (paciente: Record<string, any> = {}): any {
  const { cpf, nome, email, senha, telefone, possuiPlanoSaude, planosSaude, endereco } = paciente ?? {}
  return {
    cpf: cpf?.toString().replace(/[^0-9]/g, ''),
    nome: typeof nome === 'string' ? nome.replace(/[^a-zA-Z-à-ú\s'-]/g, '') : nome,
    email: typeof email === 'string' ? email.trim() : email,
    senha,
    telefone: typeof telefone === 'string' ? telefone.replace(/[^0-9]/g, '') : telefone,
    possuiPlanoSaude,
    planosSaude,
    endereco: endereco && {
      cep: endereco.cep?.toString().replace(/[^0-9]/g, ''),
      rua: typeof endereco.rua === 'string' ? endereco.rua.replace(/[^a-zA-ZÀ-ú\s]/g, '') : endereco.rua,
      estado: typeof endereco.estado === 'string' ? endereco.estado.trim() : endereco.estado,
      complemento: typeof endereco.complemento === 'string'
        ? endereco.complemento.replace(/[^a-zA-ZÀ-ú\s]/g, '')
        : endereco.complemento,
      numero: typeof endereco.numero === 'string' ? parseInt(endereco.numero, 10) : endereco.numero
    }
  }
}
