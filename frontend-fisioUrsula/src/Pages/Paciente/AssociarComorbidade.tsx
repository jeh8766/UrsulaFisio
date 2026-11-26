
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import ModuleLayout from '../ModuleLayout/ModuleLayout';
import './AssociarComorbidade.css';

type Paciente = {
  id: number;
  nome: string;
  ativo: boolean;
};

type Comorbidade = {
  id: number;
  nome: string;
  descricao: string | null;
};

type VinculoComorbidade = {
  id: number;
  statusDiagnostico: 'ATIVO' | 'INATIVO';
  pacienteNome: string;
  comorbidadeNome: string;
};

type CsrfResponse = {
  headerName: string;
  token: string;
};

const API_URL = (
  import.meta.env.VITE_API_URL || 'http://localhost:8080'
).replace(/\/$/, '');

async function obterCsrf(): Promise<CsrfResponse> {
  const response = await fetch(`${API_URL}/csrf`, {
    method: 'GET',
    credentials: 'include',
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error('Não foi possível obter o token de segurança.');
  }

  const csrf: CsrfResponse = await response.json();

  if (!csrf.headerName || !csrf.token) {
    throw new Error('O backend não retornou um token CSRF válido.');
  }

  return csrf;
}

async function mensagemErro(response: Response): Promise<string> {
  const texto = await response.text();

  if (!texto) {
    return `Erro HTTP ${response.status}. Não foi possível concluir a operação.`;
  }

  try {
    const dados = JSON.parse(texto);

    if (Array.isArray(dados.errors)) {
      return dados.errors
        .map(
          (item: { defaultMessage?: string; message?: string }) =>
            item.defaultMessage || item.message,
        )
        .filter(Boolean)
        .join(' ');
    }

    return (
      dados.detail ||
      dados.message ||
      dados.mensagem ||
      dados.title ||
      texto
    );
  } catch {
    return texto;
  }
}

export default function CadastroComorbidade() {
  const navigate = useNavigate();
  const { pacienteId } = useParams<{ pacienteId: string }>();

  const idPaciente = Number(pacienteId);

  const [paciente, setPaciente] = useState<Paciente | null>(null);
  const [comorbidades, setComorbidades] = useState<Comorbidade[]>([]);
  const [vinculos, setVinculos] = useState<VinculoComorbidade[]>([]);

  const [busca, setBusca] = useState('');
  const [comorbidadeSelecionada, setComorbidadeSelecionada] =
    useState<number | null>(null);

  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [removendoId, setRemovendoId] = useState<number | null>(null);

  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');

  const [atualizar, setAtualizar] = useState(0);

  const carregarDados = useCallback(async () => {
    if (!Number.isInteger(idPaciente) || idPaciente <= 0) {
      setErro(
        'ID do paciente inválido. Acesse esta página pela tela de pacientes.',
      );
      setCarregando(false);
      return;
    }

    try {
      setCarregando(true);
      setErro('');

      const [respostaPaciente, respostaComorbidades, respostaVinculos] =
        await Promise.all([
          fetch(`${API_URL}/pacientes/${idPaciente}`, {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' },
          }),

          fetch(`${API_URL}/comorbidades`, {
            method: 'GET',
            credentials: 'include',
            headers: { Accept: 'application/json' },
          }),

          fetch(
            `${API_URL}/paciente-comorbidade/paciente/${idPaciente}`,
            {
              method: 'GET',
              credentials: 'include',
              headers: { Accept: 'application/json' },
            },
          ),
        ]);

      if (!respostaPaciente.ok) {
        throw new Error(await mensagemErro(respostaPaciente));
      }

      if (!respostaComorbidades.ok) {
        throw new Error(await mensagemErro(respostaComorbidades));
      }

      if (!respostaVinculos.ok) {
        throw new Error(await mensagemErro(respostaVinculos));
      }

      const dadosPaciente: Paciente = await respostaPaciente.json();
      const dadosComorbidades: Comorbidade[] =
        await respostaComorbidades.json();
      const dadosVinculos: VinculoComorbidade[] =
        await respostaVinculos.json();

      setPaciente(dadosPaciente);
      setComorbidades(dadosComorbidades);
      setVinculos(dadosVinculos);
    } catch (e: unknown) {
      setErro(
        e instanceof Error
          ? e.message
          : 'Não foi possível carregar os dados da associação.',
      );
    } finally {
      setCarregando(false);
    }
  }, [idPaciente]);

  useEffect(() => {
    void carregarDados();
  }, [carregarDados, atualizar]);

  const vinculosAtivos = useMemo(
    () =>
      vinculos.filter(
        (vinculo) => vinculo.statusDiagnostico === 'ATIVO',
      ),
    [vinculos],
  );

  const nomesAssociados = useMemo(
    () =>
      new Set(
        vinculosAtivos.map((vinculo) =>
          vinculo.comorbidadeNome.trim().toLocaleLowerCase('pt-BR'),
        ),
      ),
    [vinculosAtivos],
  );

  const comorbidadesDisponiveis = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase('pt-BR');

    return comorbidades.filter((comorbidade) => {
      const jaAssociada = nomesAssociados.has(
        comorbidade.nome.trim().toLocaleLowerCase('pt-BR'),
      );

      const correspondeBusca =
        comorbidade.nome.toLocaleLowerCase('pt-BR').includes(termo) ||
        (comorbidade.descricao || '')
          .toLocaleLowerCase('pt-BR')
          .includes(termo);

      return !jaAssociada && correspondeBusca;
    });
  }, [comorbidades, busca, nomesAssociados]);

  async function associarComorbidade() {
    if (!paciente) {
      setErro('Não foi possível identificar o paciente.');
      return;
    }

    if (!comorbidadeSelecionada) {
      setErro('Selecione uma comorbidade para atribuir.');
      return;
    }

    try {
      setSalvando(true);
      setErro('');
      setSucesso('');

      const csrf = await obterCsrf();

      // Envia somente o identificador da comorbidade.
      const payload = {
        comorbidadeId: comorbidadeSelecionada,
      };

      const response = await fetch(
        `${API_URL}/paciente-comorbidade/paciente/${paciente.id}`,
        {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            [csrf.headerName]: csrf.token,
          },
          body: JSON.stringify(payload),
        },
      );

      if (!response.ok) {
        throw new Error(await mensagemErro(response));
      }

      setSucesso('Comorbidade atribuída ao paciente com sucesso!');
      setComorbidadeSelecionada(null);
      setBusca('');

      setAtualizar((valor) => valor + 1);
    } catch (e: unknown) {
      setErro(
        e instanceof Error
          ? e.message
          : 'Não foi possível atribuir a comorbidade.',
      );
    } finally {
      setSalvando(false);
    }
  }

  async function desassociarComorbidade(vinculo: VinculoComorbidade) {
    const confirmar = window.confirm(
      `Deseja retirar "${vinculo.comorbidadeNome}" deste paciente?`,
    );

    if (!confirmar) return;

    try {
      setRemovendoId(vinculo.id);
      setErro('');
      setSucesso('');

      const csrf = await obterCsrf();

      const response = await fetch(
        `${API_URL}/paciente-comorbidade/${vinculo.id}/inativar`,
        {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            [csrf.headerName]: csrf.token,
          },
        },
      );

      if (!response.ok) {
        throw new Error(await mensagemErro(response));
      }

      setSucesso('Comorbidade retirada do paciente com sucesso!');
      setAtualizar((valor) => valor + 1);
    } catch (e: unknown) {
      setErro(
        e instanceof Error
          ? e.message
          : 'Não foi possível retirar a comorbidade.',
      );
    } finally {
      setRemovendoId(null);
    }
  }

  return (
    <ModuleLayout
      title="Comorbidades do paciente"
      subtitle="Atribua ao paciente as comorbidades já cadastradas."
      eyebrow="GESTÃO DE PACIENTES"
    >
      <main className="cadastro-comorbidade-page associacao-comorbidade-page">
        <header className="associacao-header">
          <button
            type="button"
            className="associacao-voltar"
            onClick={() => navigate('/paciente')}
          >
            ← Voltar para pacientes
          </button>

          <div className="associacao-paciente-card">
            <div className="associacao-paciente-avatar">
              {paciente?.nome
                ?.trim()
                .split(/\s+/)
                .slice(0, 2)
                .map((parte) => parte.charAt(0).toUpperCase())
                .join('') || 'PA'}
            </div>

            <div>
              <span>PACIENTE SELECIONADO</span>
              <h2>{paciente?.nome || 'Carregando paciente...'}</h2>
              <p>
                {paciente
                  ? `Paciente #${paciente.id}`
                  : 'Identificando cadastro...'}
              </p>
            </div>

            {paciente && (
              <span
                className={`associacao-status ${
                  paciente.ativo ? 'ativo' : 'inativo'
                }`}
              >
                {paciente.ativo ? 'Ativo' : 'Inativo'}
              </span>
            )}
          </div>
        </header>

        {erro && (
          <div className="comorbidade-form-message error" role="alert">
            <span>!</span>
            {erro}
          </div>
        )}

        {sucesso && (
          <div className="comorbidade-form-message success" role="status">
            <span>✓</span>
            {sucesso}
          </div>
        )}

        {carregando ? (
          <div className="associacao-estado">
            <span className="comorbidade-loading-spinner" />
            <p>Carregando comorbidades...</p>
          </div>
        ) : (
          <>
            <section className="comorbidade-form-card associacao-form-card">
              <div className="comorbidade-form-heading">
                <div className="comorbidade-form-number">01</div>

                <div>
                  <h3>Atribuir comorbidade</h3>
                  <p>
                    Escolha uma comorbidade cadastrada para atribuí-la
                    ao paciente.
                  </p>
                </div>
              </div>

              <div className="associacao-catalogo">
                <label htmlFor="busca-comorbidade">
                  Pesquisar comorbidade
                </label>

                <div className="comorbidade-search-container">
                  <span className="comorbidade-search-icon">⌕</span>

                  <input
                    id="busca-comorbidade"
                    type="search"
                    placeholder="Digite o nome da comorbidade..."
                    value={busca}
                    onChange={(e) => {
                      setBusca(e.target.value);
                      setComorbidadeSelecionada(null);
                    }}
                  />
                </div>

                <div className="associacao-opcoes">
                  {comorbidadesDisponiveis.length > 0 ? (
                    comorbidadesDisponiveis.map((comorbidade) => (
                      <button
                        type="button"
                        key={comorbidade.id}
                        className={`associacao-opcao ${
                          comorbidadeSelecionada === comorbidade.id
                            ? 'selecionada'
                            : ''
                        }`}
                        onClick={() =>
                          setComorbidadeSelecionada(comorbidade.id)
                        }
                      >
                        <span className="associacao-opcao-check">
                          {comorbidadeSelecionada === comorbidade.id
                            ? '✓'
                            : '+'}
                        </span>

                        <span className="associacao-opcao-info">
                          <strong>{comorbidade.nome}</strong>
                          {comorbidade.descricao && (
                            <small>{comorbidade.descricao}</small>
                          )}
                        </span>
                      </button>
                    ))
                  ) : (
                    <div className="associacao-vazio">
                      {busca
                        ? 'Nenhuma comorbidade encontrada.'
                        : comorbidades.length === 0
                          ? 'Não existem comorbidades cadastradas.'
                          : 'Todas as comorbidades já foram atribuídas a este paciente.'}
                    </div>
                  )}
                </div>
              </div>

              <div className="comorbidade-form-actions">
                <button
                  type="button"
                  className="comorbidade-form-button primary"
                  onClick={associarComorbidade}
                  disabled={
                    salvando ||
                    !comorbidadeSelecionada ||
                    !paciente?.ativo
                  }
                >
                  {salvando ? 'Atribuindo...' : 'Atribuir ao paciente'}
                  {!salvando && <span>→</span>}
                </button>
              </div>

              {!paciente?.ativo && paciente && (
                <p className="associacao-aviso">
                  Este paciente está inativo. Não é possível realizar
                  novas atribuições.
                </p>
              )}
            </section>

            <section className="comorbidade-catalog-card associacao-vinculos-card">
              <div className="comorbidade-catalog-heading">
                <div className="comorbidade-catalog-title">
                  <div className="comorbidade-form-number">02</div>

                  <div>
                    <h3>Comorbidades do paciente</h3>
                    <p>
                      Comorbidades que já estão atribuídas a este paciente.
                    </p>
                  </div>
                </div>

                <div className="comorbidade-catalog-count">
                  {vinculosAtivos.length}{' '}
                  {vinculosAtivos.length === 1
                    ? 'comorbidade'
                    : 'comorbidades'}
                </div>
              </div>

              {vinculosAtivos.length > 0 ? (
                <div className="associacao-vinculos-lista">
                  {vinculosAtivos.map((vinculo) => (
                    <article
                      className="associacao-vinculo-item"
                      key={vinculo.id}
                    >
                      <div className="associacao-vinculo-icone">
                        ♡
                      </div>

                      <div className="associacao-vinculo-info">
                        <strong>{vinculo.comorbidadeNome}</strong>
                      </div>

                      <span className="associacao-vinculo-status">
                        Ativa
                      </span>

                      <button
                        type="button"
                        className="associacao-remover"
                        onClick={() =>
                          void desassociarComorbidade(vinculo)
                        }
                        disabled={removendoId !== null}
                      >
                        {removendoId === vinculo.id
                          ? 'Retirando...'
                          : 'Retirar'}
                      </button>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="comorbidade-catalog-empty">
                  <span aria-hidden="true">♡</span>
                  <h4>Nenhuma comorbidade atribuída</h4>
                  <p>
                    Selecione uma comorbidade acima para atribuí-la
                    ao paciente.
                  </p>
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </ModuleLayout>
  );
}
