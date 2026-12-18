import React, { useEffect, useState } from 'react';
import api, { mediaProfileBackgroundImageUrl } from '../services/api';
import { useNavigate } from 'react-router-dom';
import { NAVBAR_HEIGHT_CSS } from '../constants/layout';
import TopicoExpansivel from '../components/TopicoExpansivel';
// Nova UI somente do professor: CSS escopado em .professor-ui (raiz deste
// dashboard), mesmo padrão aprovado no gerente. Aluno não recebe a classe.
import './DashboardProfessor.css';
import {
  apiDateToInputDate,
  formatApiDateDisplay,
  formatApiDateTimeDisplay,
  inputDateToApiDate,
} from '../utils/dateApi';

// Hook para detectar tamanho da tela
const useResponsive = () => {
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 1024);
  const [isTablet, setIsTablet] = useState(window.innerWidth > 1024 && window.innerWidth <= 1200);

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth <= 1024);
      setIsTablet(window.innerWidth > 1024 && window.innerWidth <= 1200);
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return { isMobile, isTablet };
};

const styles = {
  container: {
    display: 'flex',
    minHeight: '100vh',
    backgroundColor: '#eef3f4',
    color: '#12262e'
  },
  sidebar: {
    width: '248px',
    backgroundColor: '#ffffff',
    color: '#12262e',
    padding: '22px 16px 18px',
    borderRight: '1px solid #dce6e9',
    display: 'flex',
    flexDirection: 'column',
    position: 'fixed',
    top: NAVBAR_HEIGHT_CSS,
    left: 0,
    height: `calc(100vh - ${NAVBAR_HEIGHT_CSS})`,
    overflowY: 'auto',
    zIndex: 10
  },
  mainContent: {
    flex: 1,
    minWidth: 0,
    marginLeft: '248px',
    padding: '26px',
    backgroundColor: '#eef3f4'
  },
  brand: {
    display: 'flex',
    alignItems: 'center',
    gap: '11px',
    padding: '2px 8px 18px',
    borderBottom: '1px solid #dce6e9',
    marginBottom: '12px'
  },
  brandName: {
    fontWeight: 800,
    fontSize: '17px',
    color: '#12262e',
    lineHeight: 1.05,
    letterSpacing: '0.02em'
  },
  brandSub: {
    fontSize: '11px',
    color: '#5d747d',
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    marginTop: '3px',
    fontWeight: 600
  },
  navLabel: {
    fontSize: '11px',
    letterSpacing: '0.14em',
    textTransform: 'uppercase',
    color: '#5d747d',
    padding: '6px 10px 4px',
    fontWeight: 700
  },
  pageHead: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: '8px 20px',
    marginBottom: '18px',
    backgroundColor: '#ffffff',
    color: '#12262e',
    border: '1px solid #dce6e9',
    borderRadius: '20px',
    padding: '22px 26px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05), 0 8px 24px -16px rgba(8,47,62,0.22)'
  },
  pageHeadTitle: {
    fontSize: '30px',
    margin: 0,
    fontWeight: 800,
    color: '#12262e',
    lineHeight: 1.15
  },
  pageHeadSub: {
    margin: '5px 0 0',
    color: '#47616b',
    fontSize: '15px'
  },
  headDate: {
    marginLeft: 'auto',
    textAlign: 'right',
    color: '#47616b',
    fontSize: '14px',
    textTransform: 'capitalize'
  },
  profileSection: {
    marginTop: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: '11px',
    padding: '12px',
    backgroundColor: '#f2f7f8',
    border: '1px solid #dce6e9',
    borderRadius: '14px'
  },
  profilePhoto: {
    width: '42px',
    height: '42px',
    flexShrink: 0,
    borderRadius: '50%',
    backgroundColor: '#E0CC98',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '15px',
    fontWeight: 700,
    color: '#3D3419'
  },
  profileName: {
    fontSize: '15px',
    fontWeight: 700,
    color: '#12262e',
    lineHeight: 1.2
  },
  profileStatus: {
    fontSize: '13px',
    color: '#4c6670',
    marginTop: '3px',
    display: 'flex',
    alignItems: 'center',
    gap: '6px'
  },
  menuItem: {
    display: 'flex',
    alignItems: 'center',
    padding: '11px 12px',
    marginBottom: '2px',
    borderRadius: '11px',
    cursor: 'pointer',
    transition: 'background-color 0.15s ease, color 0.15s ease',
    fontSize: '15px',
    fontWeight: 500,
    color: '#33525e'
  },
  activeMenuItem: {
    backgroundColor: '#1a7591',
    color: '#ffffff',
    fontWeight: 700
  },
  menuIcon: {
    marginRight: '12px',
    fontSize: '20px',
    flexShrink: 0,
    lineHeight: 1
  },
  menuItemLabel: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
    lineHeight: 1.25
  },
  contentArea: {
    backgroundColor: 'white',
    border: '1px solid #dce6e9',
    borderRadius: '20px',
    padding: '26px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05), 0 8px 24px -16px rgba(8,47,62,0.22)',
    marginBottom: '20px'
  },
  contentTitle: {
    fontSize: '20px',
    fontWeight: 800,
    color: '#12262e',
    marginBottom: '20px',
    display: 'flex',
    alignItems: 'center',
    gap: '10px'
  },
  statsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
    gap: '16px'
  },
  statCard: {
    backgroundColor: 'white',
    padding: '20px',
    borderRadius: '16px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05)',
    border: '1px solid #dce6e9'
  },
  statTitle: {
    fontSize: '12px',
    color: '#5d747d',
    marginBottom: '8px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    fontWeight: '600'
  },
  statValue: {
    fontSize: '28px',
    fontWeight: 'bold',
    color: '#1a7591',
    marginBottom: '4px'
  },
  statSubtitle: {
    fontSize: '12px',
    color: '#5d747d'
  },
  form: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))',
    gap: '20px'
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    minWidth: 0
  },
  label: {
    fontSize: '14px',
    color: '#47616b',
    fontWeight: '500'
  },
  input: {
    padding: '12px',
    border: '1.5px solid #dce6e9',
    borderRadius: '11px',
    backgroundColor: '#fbfdfe',
    color: '#12262e',
    fontSize: '16px',
    transition: 'border-color 0.3s ease',
    overflowWrap: 'anywhere'
  },
  textarea: {
    padding: '12px',
    border: '1.5px solid #dce6e9',
    borderRadius: '11px',
    backgroundColor: '#fbfdfe',
    fontSize: '16px',
    resize: 'vertical',
    minHeight: '100px'
  },
  buttonGroup: {
    display: 'flex',
    gap: '12px',
    marginTop: '20px',
    flexWrap: 'wrap'
  },
  primaryButton: {
    backgroundColor: '#1a7591',
    color: 'white',
    border: 'none',
    borderRadius: '11px',
    padding: '10px 18px',
    fontSize: '14px',
    fontWeight: 'bold',
    cursor: 'pointer',
    transition: 'all 0.3s ease'
  },
  secondaryButton: {
    backgroundColor: '#f2f7f8',
    color: '#33525e',
    border: '1px solid #dce6e9',
    borderRadius: '11px',
    padding: '10px 18px',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'all 0.3s ease'
  },
  table: {
    width: '100%',
    tableLayout: 'fixed',
    borderCollapse: 'collapse',
    marginTop: '4px'
  },
  th: {
    backgroundColor: '#e3eff3',
    padding: '12px',
    textAlign: 'left',
    fontWeight: '600',
    color: '#0f556e',
    borderBottom: '1px solid #dce6e9'
  },
  td: {
    padding: '12px',
    borderBottom: '1px solid #e7eef0',
    color: '#12262e'
  },
  statusBadge: {
    padding: '4px 12px',
    borderRadius: '20px',
    fontSize: '12px',
    fontWeight: 'bold'
  },
  statusActive: {
    backgroundColor: '#e8f5e9',
    color: '#2e7d32'
  },
  statusInactive: {
    backgroundColor: '#ffebee',
    color: '#c62828'
  },
  error: {
    backgroundColor: '#ffebee',
    color: '#c62828',
    padding: '16px',
    borderRadius: '12px',
    marginBottom: '20px'
  },
  success: {
    backgroundColor: '#e8f5e9',
    color: '#2e7d32',
    padding: '16px',
    borderRadius: '12px',
    marginBottom: '20px'
  },
  noData: {
    textAlign: 'center',
    color: '#5d747d',
    padding: '32px 16px',
    fontSize: '16px'
  },
  modal: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    background: 'rgba(8,47,62,0.5)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
    padding: '12px'
  },
  modalContent: {
    background: '#fff',
    color: '#12262e',
    padding: '26px',
    borderRadius: '20px',
    width: '100%',
    maxWidth: '600px',
    maxHeight: '90vh',
    overflow: 'auto'
  },
  modalTitle: {
    fontSize: '20px',
    fontWeight: 800,
    color: '#12262e',
    marginBottom: '16px'
  },
  checkboxContainer: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '12px',
    border: '1px solid #dce6e9',
    borderRadius: '12px',
    marginBottom: '8px'
  },
  checkbox: {
    width: '18px',
    height: '18px',
    flexShrink: 0
  },
  checkboxLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: '16px'
  },
  actionButton: {
    backgroundColor: '#1a7591',
    color: 'white',
    border: 'none',
    borderRadius: '11px',
    padding: '8px 14px',
    fontSize: '13px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'background-color 0.3s ease',
    whiteSpace: 'nowrap'
  },
  cancelButton: {
    backgroundColor: '#f2f7f8',
    color: '#33525e',
    border: '1px solid #dce6e9',
    borderRadius: '11px',
    padding: '8px 16px',
    fontSize: '14px',
    cursor: 'pointer',
    transition: 'background-color 0.3s ease'
  },
  centroCard: {
    padding: '20px',
    border: '1px solid #dce6e9',
    backgroundColor: '#fbfdfe',
    borderRadius: '14px',
    cursor: 'pointer',
    transition: 'all 0.3s ease'
  }
};

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

function DashboardProfessor({ user }) {
  const { isMobile, isTablet } = useResponsive();
  const navigate = useNavigate();
  const [activeSection, setActiveSection] = useState('dashboard');
  const [turmas, setTurmas] = useState([]);
  const [centros, setCentros] = useState([]);
  const [ctSelecionado, setCtSelecionado] = useState(null);
  const [loading, setLoading] = useState(true);
  const [professor, setProfessor] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    telefone: '',
    endereco: '',
    data_nascimento: ''
  });
  const [success, setSuccess] = useState('');
  const [erro, setErro] = useState('');
  const [turmaPresenca, setTurmaPresenca] = useState(null);
  const [alunosPresenca, setAlunosPresenca] = useState([]);
  const [loadingPresenca, setLoadingPresenca] = useState(false);
  const [presencas, setPresencas] = useState({});
  const [observacaoMeta, setObservacaoMeta] = useState(null);
  const [observacaoTexto, setObservacaoTexto] = useState('');
  const [loadingObservacao, setLoadingObservacao] = useState(false);
  const [savingObservacao, setSavingObservacao] = useState(false);
  const [checkinsAvulsos, setCheckinsAvulsos] = useState([]);
  const [loadingAvulsos, setLoadingAvulsos] = useState(false);
  const [fotoPerfil, setFotoPerfil] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [uploadingFoto, setUploadingFoto] = useState(false);

  // Verificar se o usuário existe e é do tipo professor
  useEffect(() => {
    if (!user) {
      navigate('/login');
      return;
    }

    if (user.tipo !== 'professor') {
      navigate('/dashboard');
      return;
    }
  }, [user, navigate]);

  useEffect(() => {
    async function fetchTurmas() {
      if (!user?.id) return;
      
      try {
        setLoading(true);
        const resp = await api.get('turmas/', { params: { professor: user.id } });
        const turmasData = resp.data.results || resp.data;
        setTurmas(turmasData);

        // Extrai centros únicos dessas turmas
        const centrosMap = {};
        turmasData.forEach(turma => {
          if (turma.ct) {
            const centroId = typeof turma.ct === 'object' ? turma.ct.id : turma.ct;
            const centroNome = turma.ct_nome || (typeof turma.ct === 'object' ? turma.ct.nome : '');
            
            if (centroId && centroNome && !centrosMap[centroId]) {
              centrosMap[centroId] = {
                id: centroId,
                nome: centroNome
              };
            }
          }
        });
        
        const centrosArray = Object.values(centrosMap);
        setCentros(centrosArray);
      } catch (err) {
        console.error('❌ Erro ao buscar turmas:', err);
        setErro('Erro ao carregar turmas.');
      } finally {
        setLoading(false);
      }
    }
    fetchTurmas();
  }, [user?.id]);

  useEffect(() => {
    async function fetchPainel() {
      if (!user?.id) return;
      
      try {
        setLoading(true);
        const painelResp = await api.get('funcionarios/painel-professor/');
        setProfessor(painelResp.data);
        setForm({
          first_name: painelResp.data.first_name || '',
          last_name: painelResp.data.last_name || '',
          email: painelResp.data.email || '',
          telefone: painelResp.data.telefone || '',
          endereco: painelResp.data.endereco || '',
          data_nascimento: apiDateToInputDate(painelResp.data.data_nascimento || '') || ''
        });
      } catch (err) {
        setErro('Erro ao carregar dados do painel do professor.');
      } finally {
        setLoading(false);
      }
    }
    fetchPainel();
  }, [user?.id]);

  const handleFotoChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validar tipo de arquivo
      if (!file.type.startsWith('image/')) {
        setErro('Por favor, selecione apenas arquivos de imagem.');
        return;
      }
      
      // Validar tamanho (máximo 5MB)
      if (file.size > 5 * 1024 * 1024) {
        setErro('A imagem deve ter no máximo 5MB.');
        return;
      }
      
      setFotoPerfil(file);
      
      // Criar preview
      const reader = new FileReader();
      reader.onload = (e) => {
        setFotoPreview(e.target.result);
      };
      reader.readAsDataURL(file);
      setErro('');
    }
  };

  const handleUploadFoto = async () => {
    if (!fotoPerfil) {
      setErro('Por favor, selecione uma imagem.');
      return;
    }

    try {
      setUploadingFoto(true);
      setErro('');
      
      const formData = new FormData();
      formData.append('foto_perfil', fotoPerfil);
      
      await api.put(`usuarios/${professor.id}/`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      setSuccess('Foto de perfil atualizada com sucesso!');
      setFotoPerfil(null);
      setFotoPreview(null);
      
      // Atualizar dados do professor com timestamp para forçar reload da imagem
      const resp = await api.get('funcionarios/painel-professor/');
      const professorAtualizado = {
        ...resp.data,
        _photoTimestamp: Date.now() // Cache-bust para forçar reload da foto
      };
      setProfessor(professorAtualizado);
      
    } catch (err) {
      console.error('Erro ao fazer upload da foto:', err);
      setErro(err.response?.data?.error || 'Erro ao fazer upload da foto.');
    } finally {
      setUploadingFoto(false);
    }
  };

  const handleCancelFoto = () => {
    setFotoPerfil(null);
    setFotoPreview(null);
    setErro('');
  };

  // Check-ins Wellhub sem reserva de hoje no centro selecionado
  useEffect(() => {
    if (!ctSelecionado?.id) {
      setCheckinsAvulsos([]);
      return;
    }
    let cancelado = false;
    (async () => {
      try {
        setLoadingAvulsos(true);
        const resp = await api.get('wellhub/checkins-avulsos/', {
          params: { ct_id: ctSelecionado.id },
        });
        if (!cancelado) {
          setCheckinsAvulsos(Array.isArray(resp.data) ? resp.data : resp.data.results || []);
        }
      } catch (err) {
        if (!cancelado) setCheckinsAvulsos([]);
      } finally {
        if (!cancelado) setLoadingAvulsos(false);
      }
    })();
    return () => { cancelado = true; };
  }, [ctSelecionado?.id]);

  // Turmas do centro selecionado
  const turmasDoCentro = ctSelecionado
    ? turmas.filter(turma => {
        const turmaCtId = typeof turma.ct === 'object' ? turma.ct.id : turma.ct;
        return turmaCtId === ctSelecionado.id;
      })
    : [];

  const handleEdit = () => {
    setEditMode(true);
    setSuccess('');
    setErro('');
  };

  const handleCancel = () => {
    setEditMode(false);
    setForm({
      first_name: professor?.first_name || '',
      last_name: professor?.last_name || '',
      email: professor?.email || '',
      telefone: professor?.telefone || '',
      endereco: professor?.endereco || '',
      data_nascimento: apiDateToInputDate(professor?.data_nascimento || '') || ''
    });
    setErro('');
    setSuccess('');
  };

  const handleChange = e => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const handleSave = async e => {
    e.preventDefault();
    setErro('');
    setSuccess('');
    try {
      const payload = {
        ...form,
        data_nascimento: form.data_nascimento
          ? inputDateToApiDate(form.data_nascimento) || form.data_nascimento
          : form.data_nascimento,
      };
      const resp = await api.put('funcionarios/atualizar-dados-professor/', payload);
      setProfessor(resp.data);
      setEditMode(false);
      setSuccess('Dados atualizados com sucesso!');
    } catch (err) {
      setErro('Erro ao atualizar dados.');
    }
  };

  const MAX_OBSERVACAO_AULA_CHARS = 1000;

  const fecharModalPresenca = () => {
    setTurmaPresenca(null);
    setPresencas({});
    setAlunosPresenca([]);
    setObservacaoMeta(null);
    setObservacaoTexto('');
  };

  const handleAbrirModalPresenca = async (turma) => {
    setTurmaPresenca(turma);
    setPresencas({});
    setAlunosPresenca([]);
    setObservacaoMeta(null);
    setObservacaoTexto('');
    try {
      setLoadingPresenca(true);
      setErro('');
      const resp = await api.get(`funcionarios/verificar-checkin/${turma.id}/`);
      setAlunosPresenca(resp.data.alunos || []);
      try {
        setLoadingObservacao(true);
        const obsResp = await api.get(`funcionarios/observacao-aula/${turma.id}/`, {
          params: { data: resp.data.data },
        });
        setObservacaoMeta(obsResp.data);
        setObservacaoTexto(obsResp.data.texto || '');
      } catch (e) {
        console.error('Erro ao carregar observação:', e);
        setObservacaoMeta(null);
        setObservacaoTexto('');
      } finally {
        setLoadingObservacao(false);
      }
    } catch (err) {
      console.error('Erro ao carregar alunos:', err);
      setErro('Erro ao carregar alunos da turma.');
      setTurmaPresenca(null);
    } finally {
      setLoadingPresenca(false);
    }
  };

  const handleSalvarObservacaoAula = async () => {
    if (!turmaPresenca?.id) return;
    const t = observacaoTexto.trim();
    if (t.length < 1 || t.length > MAX_OBSERVACAO_AULA_CHARS) {
      setErro(`Observação: informe entre 1 e ${MAX_OBSERVACAO_AULA_CHARS} caracteres.`);
      return;
    }
    try {
      setSavingObservacao(true);
      setErro('');
      const r = await api.put(`funcionarios/observacao-aula/${turmaPresenca.id}/`, { texto: t });
      setObservacaoMeta(r.data);
      setObservacaoTexto(r.data.texto || '');
      setSuccess('Observação salva.');
    } catch (err) {
      console.error(err);
      setErro(err.response?.data?.error || 'Erro ao salvar observação.');
    } finally {
      setSavingObservacao(false);
    }
  };

  const handlePresencaChange = (alunoId, checked) => {
    const id = String(alunoId);
    setPresencas(prev => ({
      ...prev,
      [id]: checked
    }));
  };

  const handleRegistrarPresenca = async () => {
    if (!turmaPresenca) return;

    const alunosIds = Object.keys(presencas).filter(id => presencas[id] === true).map(String);
    if (alunosIds.length === 0) {
      setErro('Selecione pelo menos um aluno ou aula experimental.');
      return;
    }

    try {
      setErro('');
      const response = await api.post(`funcionarios/registrar-presenca/${turmaPresenca.id}/`, {
        presenca: alunosIds
      });
      fecharModalPresenca();
      setSuccess(response.data.message || 'Presenças registradas com sucesso!');
      if (response.data.warning) {
        setSuccess(prev => `${prev} ${response.data.warning}`);
      }
    } catch (err) {
      console.error('Erro ao registrar presença:', err);
      setErro(err.response?.data?.error || 'Erro ao registrar presenças.');
    }
  };

  const renderDashboard = () => (
    <div>
      <TopicoExpansivel
        titulo="Indicadores"
        icone="📊"
        descricao="Suas turmas, centros e alunos em números."
        inicialmenteAberto
      >
      <div className="professor-stats" style={styles.statsGrid}>
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Status do Professor</div>
          <div style={styles.statValue}>
            <span style={{
              ...styles.statusBadge,
              ...(professor?.ativo ? styles.statusActive : styles.statusInactive)
            }}>
              {professor?.ativo ? 'Ativo' : 'Inativo'}
            </span>
          </div>
          <div style={styles.statSubtitle}>Status atual do professor</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Turmas Ativas</div>
          <div style={styles.statValue}>{turmas.length}</div>
          <div style={styles.statSubtitle}>Total de turmas responsável</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Centros de Treinamento</div>
          <div style={styles.statValue}>{centros.length}</div>
          <div style={styles.statSubtitle}>Centros onde atua</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Total de Alunos</div>
          <div style={styles.statValue}>
            {turmas.reduce((total, turma) => total + (turma.alunos_count || 0), 0)}
          </div>
          <div style={styles.statSubtitle}>Alunos em todas as turmas</div>
        </div>
      </div>
      </TopicoExpansivel>

      <TopicoExpansivel
        titulo="Centros de Treinamento"
        icone="🏢"
        descricao="Escolha um centro para ver suas turmas e registrar presença."
        inicialmenteAberto
      >

        {centros.length === 0 ? (
          <p style={styles.noData}>Nenhum centro encontrado.</p>
        ) : (
          <div style={{ display: 'grid', gap: '16px' }}>
            {centros.map(ct => (
              <div key={ct.id} style={styles.centroCard}
                onClick={() => {
                  setCtSelecionado(ct);
                  setActiveSection('turmas');
                }}
              >
                <h4 style={{ margin: '0 0 8px 0', color: '#1a7591' }}>{ct.nome}</h4>
                <p style={{ margin: 0, color: '#666' }}>
                  Clique para ver as turmas deste centro
                </p>
              </div>
            ))}
          </div>
        )}
      </TopicoExpansivel>
    </div>
  );

  const renderMeuPerfil = () => (
    <div>
      <TopicoExpansivel
        titulo="Foto de Perfil"
        icone="📷"
        descricao="Sua foto exibida no painel."
        inicialmenteAberto
      >

        <div className="photo-upload-container" style={{
          display: 'flex',
          alignItems: 'center',
          gap: '30px',
          flexWrap: 'wrap'
        }}>
          {/* Foto Atual */}
          <div style={{ textAlign: 'center' }}>
            <div style={{
              width: '120px',
              height: '120px',
              borderRadius: '50%',
              backgroundColor: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 10px',
              fontSize: '48px',
              color: '#1a7591',
              border: '3px solid #e0e0e0',
              overflow: 'hidden',
              backgroundImage: mediaProfileBackgroundImageUrl(professor?.foto_perfil, professor?._photoTimestamp),
              backgroundSize: 'cover',
              backgroundPosition: 'center'
            }}>
              {!professor?.foto_perfil && getInitials(`${professor?.first_name} ${professor?.last_name}`)}
            </div>
            <p style={{ fontSize: '14px', color: '#666', margin: 0 }}>
              Foto Atual
            </p>
          </div>
          
          {/* Preview da Nova Foto */}
          {fotoPreview && (
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: '120px',
                height: '120px',
                borderRadius: '50%',
                backgroundImage: `url(${fotoPreview})`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                margin: '0 auto 10px',
                border: '3px solid #4caf50'
              }} />
              <p style={{ fontSize: '14px', color: '#4caf50', margin: 0, fontWeight: 'bold' }}>
                Nova Foto
              </p>
            </div>
          )}
          
          {/* Controles de Upload */}
          <div className="photo-upload-controls" style={{ flex: 1, minWidth: '250px' }}>
            <div style={{ marginBottom: '15px' }}>
              <input
                type="file"
                accept="image/*"
                onChange={handleFotoChange}
                style={{ display: 'none' }}
                id="foto-input"
              />
              <label
                htmlFor="foto-input"
                style={{
                  backgroundColor: '#1a7591',
                  color: 'white',
                  padding: '12px 20px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'inline-block',
                  fontSize: '14px',
                  fontWeight: 'bold',
                  transition: 'all 0.3s ease'
                }}
              >
                📁 Selecionar Foto
              </label>
            </div>
            
            {fotoPerfil && (
              <div style={{
                backgroundColor: '#e8f5e9',
                padding: '12px',
                borderRadius: '8px',
                marginBottom: '15px'
              }}>
                <p style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#2e7d32' }}>
                  <strong>Arquivo selecionado:</strong> {fotoPerfil.name}
                </p>
                <p style={{ margin: 0, fontSize: '12px', color: '#666' }}>
                  Tamanho: {(fotoPerfil.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            )}
            
            {fotoPerfil && (
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  onClick={handleUploadFoto}
                  disabled={uploadingFoto}
                  style={{
                    backgroundColor: '#4caf50',
                    color: 'white',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '8px 16px',
                    fontSize: '14px',
                    cursor: uploadingFoto ? 'not-allowed' : 'pointer',
                    opacity: uploadingFoto ? 0.7 : 1
                  }}
                >
                  {uploadingFoto ? 'Enviando...' : 'Salvar Foto'}
                </button>
                <button
                  onClick={handleCancelFoto}
                  style={{
                    backgroundColor: '#f5f5f5',
                    color: '#666',
                    border: 'none',
                    borderRadius: '6px',
                    padding: '8px 16px',
                    fontSize: '14px',
                    cursor: 'pointer'
                  }}
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>
        
        <div style={{
          marginTop: '15px',
          padding: '12px',
          backgroundColor: '#fff3cd',
          borderRadius: '6px',
          border: '1px solid #ffeaa7'
        }}>
          <p style={{ margin: 0, fontSize: '12px', color: '#856404' }}>
            <strong>💡 Dica:</strong> Use imagens quadradas para melhor resultado. 
            Formatos aceitos: JPG, PNG, GIF. Tamanho máximo: 5MB.
          </p>
        </div>
      </TopicoExpansivel>

      <TopicoExpansivel
        titulo="Dados pessoais"
        icone="👤"
        descricao="Nome, contato e endereço cadastrados."
        inicialmenteAberto
      >
        {editMode ? (
        <form onSubmit={handleSave} style={styles.form}>
          <div style={styles.formGroup}>
            <label style={styles.label}>Nome</label>
            <input
              type="text"
              name="first_name"
              value={form.first_name}
              onChange={handleChange}
              style={styles.input}
              required
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Sobrenome</label>
            <input
              type="text"
              name="last_name"
              value={form.last_name}
              onChange={handleChange}
              style={styles.input}
              required
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Email</label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              style={styles.input}
              required
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Telefone</label>
            <input
              type="tel"
              name="telefone"
              value={form.telefone}
              onChange={handleChange}
              style={styles.input}
              required
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Endereço</label>
            <input
              type="text"
              name="endereco"
              value={form.endereco}
              onChange={handleChange}
              style={styles.input}
            />
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Data de Nascimento</label>
            <input
              type="date"
              name="data_nascimento"
              value={form.data_nascimento}
              onChange={handleChange}
              style={styles.input}
            />
          </div>
          <div style={styles.buttonGroup}>
            <button type="submit" style={styles.primaryButton}>
              Salvar Alterações
            </button>
            <button
              type="button"
              onClick={handleCancel}
              style={styles.secondaryButton}
            >
              Cancelar
            </button>
          </div>
          </form>
        ) : (
        <div style={styles.form}>
          <div style={styles.formGroup}>
            <label style={styles.label}>Nome Completo</label>
            <div style={styles.input}>
              {professor?.first_name} {professor?.last_name}
            </div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Email</label>
            <div style={styles.input}>{professor?.email}</div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Telefone</label>
            <div style={styles.input}>{professor?.telefone}</div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Endereço</label>
            <div style={styles.input}>{professor?.endereco || '-'}</div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Data de Nascimento</label>
            <div style={styles.input}>
              {professor?.data_nascimento
                ? formatApiDateDisplay(professor.data_nascimento)
                : '-'}
            </div>
          </div>
          <div style={styles.buttonGroup}>
            <button
              onClick={handleEdit}
              style={styles.primaryButton}
            >
              Editar Perfil
            </button>
          </div>
        </div>
        )}
      </TopicoExpansivel>
    </div>
  );

  const renderTurmas = () => (
    <div>

      {ctSelecionado && (
        <div style={{
          backgroundColor: '#e3eff3',
          border: '1px solid #c8dde4',
          padding: '16px',
          borderRadius: '14px',
          marginBottom: '16px',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '10px',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <h3 style={{ margin: 0, color: '#0f556e' }}>
              Centro: {ctSelecionado.nome}
            </h3>
          </div>
          <button
            onClick={() => setCtSelecionado(null)}
            style={styles.cancelButton}
          >
            Voltar para Todos os Centros
          </button>
        </div>
      )}
      
      {!ctSelecionado && (
        <TopicoExpansivel
          titulo="Selecione um Centro de Treinamento"
          icone="🏢"
          descricao="Escolha o centro para ver suas turmas e registrar presença."
          inicialmenteAberto
        >

        {centros.length === 0 ? (
            <p style={styles.noData}>Nenhum centro encontrado.</p>
        ) : (
            <div style={{ display: 'grid', gap: '16px' }}>
            {centros.map(ct => (
                <div key={ct.id} style={styles.centroCard} onClick={() => setCtSelecionado(ct)}>
                  <h4 style={{ margin: '0 0 8px 0', color: '#1a7591' }}>{ct.nome}</h4>
                  <p style={{ margin: 0, color: '#666' }}>
                    Clique para ver as turmas deste centro
                  </p>
                </div>
              ))}
            </div>
        )}
        </TopicoExpansivel>
      )}

      {ctSelecionado && (
        <TopicoExpansivel
          titulo={`Turmas do Centro: ${ctSelecionado.nome}`}
          icone="👥"
          descricao="Dias, horários e registro de presença das suas turmas."
          inicialmenteAberto
        >

          {turmasDoCentro.length === 0 ? (
            <p style={styles.noData}>Nenhuma turma encontrada neste centro.</p>
          ) : (
            <div className="table-responsive professor-turmas-table-wrap">
          <table className="table professor-turmas-table" style={styles.table}>
            <colgroup>
              <col style={{ width: '10%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '14%' }} />
              <col style={{ width: '27%' }} />
            </colgroup>
            <thead>
              <tr>
                <th style={styles.th}>Turma</th>
                <th style={styles.th}>Dias</th>
                <th style={styles.th}>Horário</th>
                <th style={styles.th}>Alunos Ativos</th>
                <th style={styles.th}>Capacidade</th>
                <th style={styles.th}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {turmasDoCentro.map(turma => (
                <tr key={turma.id}>
                  <td style={styles.td}>{turma.id}</td>
                      <td style={styles.td}>
                        {Array.isArray(turma.dias_semana_nomes) 
                          ? turma.dias_semana_nomes.join(', ') 
                          : turma.dias_semana_nomes}
                      </td>
                  <td style={styles.td}>{turma.horario}</td>
                  <td style={styles.td}>{turma.alunos_count}</td>
                  <td style={styles.td}>{turma.capacidade_maxima}</td>
                  <td style={styles.td}>
                    <button
                          className="professor-registrar-presenca"
                          style={styles.actionButton}
                      onClick={() => handleAbrirModalPresenca(turma)}
                    >
                      Registrar Presença
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
        </TopicoExpansivel>
      )}

      {ctSelecionado && (
        <TopicoExpansivel
          titulo="Check-ins Wellhub sem reserva (hoje)"
          icone="🏐"
          descricao="Alunos Wellhub que fizeram check-in presencial sem reservar o slot."
          inicialmenteAberto
        >
          {loadingAvulsos ? (
            <p style={styles.noData}>Carregando check-ins...</p>
          ) : checkinsAvulsos.length === 0 ? (
            <p style={styles.noData}>Nenhum check-in Wellhub sem reserva hoje neste centro.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {checkinsAvulsos.map((avulso) => (
                <div
                  key={avulso.id}
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '8px',
                    alignItems: 'center',
                    padding: '10px 12px',
                    border: '1px solid #c8e6c9',
                    borderRadius: '10px',
                    backgroundColor: '#e8f5e9',
                  }}
                >
                  <strong style={{ color: '#2e7d32' }}>{avulso.cadastro_nome}</strong>
                  <span>check-in às {avulso.horario}</span>
                  <span style={{
                    fontSize: '11px',
                    padding: '2px 6px',
                    borderRadius: 3,
                    backgroundColor: '#2e7d32',
                    color: 'white',
                  }}>
                    Wellhub sem reserva
                  </span>
                  <span style={{ color: '#555' }}>
                    {avulso.turma_horario
                      ? `Turma das ${avulso.turma_horario}`
                      : 'Sem turma identificada pelo horário'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </TopicoExpansivel>
      )}
    </div>
  );

  if (loading) return <div className="professor-ui" style={styles.container}>Carregando...</div>;
  if (erro) return <div className="professor-ui" style={{ ...styles.container, color: '#c62828', padding: '26px' }}>{erro}</div>;

  // Estilos responsivos dinâmicos
  const responsiveStyles = {
    container: {
      ...styles.container,
      flexDirection: isMobile ? 'column' : 'row'
    },
    sidebar: {
      ...styles.sidebar,
      width: isMobile ? '100%' : (isTablet ? '240px' : '248px'),
      position: isMobile ? 'relative' : 'fixed',
      top: isMobile ? 'auto' : NAVBAR_HEIGHT_CSS,
      height: isMobile ? 'auto' : `calc(100vh - ${NAVBAR_HEIGHT_CSS})`,
      borderRight: isMobile ? 'none' : styles.sidebar.borderRight,
      borderBottom: isMobile ? '1px solid #dce6e9' : 'none'
    },
    mainContent: {
      ...styles.mainContent,
      marginLeft: isMobile ? '0' : (isTablet ? '240px' : '248px'),
      padding: isMobile ? '14px' : '26px'
    }
  };

  const cabecalhosSecao = {
    dashboard: [`Olá, ${professor?.first_name || 'professor'}`, 'Suas turmas e centros, em resumo.'],
    perfil: ['Meu Perfil', 'Seus dados e foto de perfil.'],
    turmas: ['Minhas Turmas', 'Turmas por centro e registro de presença.'],
  };
  const [tituloSecao, subtituloSecao] =
    cabecalhosSecao[activeSection] || cabecalhosSecao.dashboard;
  const dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="professor-ui" style={responsiveStyles.container}>
      {/* Sidebar clara da nova UI (somente professor) */}
      <div className="professor-sidebar" style={responsiveStyles.sidebar}>
        <div className="professor-brand" style={styles.brand}>
          <svg width="40" height="40" viewBox="0 0 48 48" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx="24" cy="24" r="22" fill="#E0CC98" />
            <path d="M4 18c8 5 14 5 20 0s12-5 20 0M4 30c8-5 14-5 20 0s12 5 20 0M24 2v44" fill="none" stroke="#0d4256" strokeWidth="3" />
          </svg>
          <div>
            <div style={styles.brandName}>CT SUPERA</div>
            <div style={styles.brandSub}>Vôlei de praia</div>
          </div>
        </div>
        <div className="professor-nav-label" style={styles.navLabel}>Professor</div>
        <nav className="professor-nav" aria-label="Navegação do professor">
          <div
            className="professor-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'dashboard' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('dashboard')}
          >
            <span style={styles.menuIcon}>📊</span>
            <span style={styles.menuItemLabel}>Dashboard</span>
          </div>
          <div
            className="professor-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'perfil' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('perfil')}
          >
            <span style={styles.menuIcon}>👤</span>
            <span style={styles.menuItemLabel}>Meu Perfil</span>
          </div>
          <div
            className="professor-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'turmas' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('turmas')}
          >
            <span style={styles.menuIcon}>👥</span>
            <span style={styles.menuItemLabel}>Minhas Turmas</span>
          </div>
        </nav>

        <div className="professor-profile" style={styles.profileSection}>
          <div style={{
            ...styles.profilePhoto,
            backgroundImage: mediaProfileBackgroundImageUrl(professor?.foto_perfil, professor?._photoTimestamp),
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}>
            {!professor?.foto_perfil && getInitials(`${professor?.first_name} ${professor?.last_name}`)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={styles.profileName}>
              {professor?.first_name} {professor?.last_name}
            </div>
            <div style={styles.profileStatus}>
              <span>Professor</span>
              <span style={{
                ...styles.statusBadge,
                ...(professor?.ativo ? styles.statusActive : styles.statusInactive)
              }}>
                {professor?.ativo ? 'Ativo' : 'Inativo'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="professor-main" style={responsiveStyles.mainContent}>
        {/* Saudação clara e legível da prévia aprovada */}
        <div className="professor-page-head" style={styles.pageHead}>
          <div>
            <h1 style={styles.pageHeadTitle}>{tituloSecao}</h1>
            <p style={styles.pageHeadSub}>{subtituloSecao}</p>
          </div>
          <div className="professor-head-date" style={styles.headDate}>{dataHoje}</div>
        </div>
        {erro && (
          <div style={styles.error}>
            {erro}
          </div>
        )}

        {success && <div style={styles.success}>{success}</div>}

        <div className="professor-content" style={styles.contentArea}>
          {activeSection === 'dashboard' && renderDashboard()}
          {activeSection === 'perfil' && renderMeuPerfil()}
          {activeSection === 'turmas' && renderTurmas()}
        </div>
      </div>

      {/* Modal de Registrar Presença */}
      {turmaPresenca && (
        <div className="modal" style={styles.modal}>
          <div className="modal-content" style={styles.modalContent}>
            <h2 className="modal-title" style={styles.modalTitle}>
              Registrar Presença - Turma {turmaPresenca.id}
            </h2>
            <p><strong>Centro:</strong> {turmaPresenca.ct_nome}</p>
            <p><strong>Horário:</strong> {turmaPresenca.horario}</p>
            <p><strong>Dias:</strong> {
              Array.isArray(turmaPresenca.dias_semana_nomes) 
                ? turmaPresenca.dias_semana_nomes.join(', ') 
                : turmaPresenca.dias_semana_nomes
            }</p>
            
            <div style={{ marginTop: '20px' }}>
              <h3 style={{ marginBottom: '16px' }}>Alunos</h3>
              <p style={{ fontSize: '13px', color: '#666', marginBottom: '12px', lineHeight: 1.45 }}>
                💡 O check-in no app é feito pelo aluno. Aqui você confirma quem compareceu à aula; pode marcar
                presença mesmo sem check-in no app (ex.: sem celular ou inadimplente).
                No Desafio CT Supera, confirmar presença vale 2 pontos ao aluno (7 com o check-in dele).
              </p>
              <div style={{ marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #eee' }}>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '15px' }}>Observação da aula (interna)</h4>
                <p style={{ fontSize: '12px', color: '#666', marginBottom: '8px' }}>
                  Visível ao gerente. Edição apenas no dia da aula. Máximo {MAX_OBSERVACAO_AULA_CHARS} caracteres.
                </p>
                {loadingObservacao ? (
                  <p style={{ fontSize: '13px', color: '#666' }}>Carregando observação...</p>
                ) : observacaoMeta?.pode_editar ? (
                  <>
                    <textarea
                      value={observacaoTexto}
                      onChange={e => setObservacaoTexto(e.target.value)}
                      maxLength={MAX_OBSERVACAO_AULA_CHARS}
                      rows={4}
                      style={{
                        width: '100%',
                        padding: '8px',
                        fontSize: '14px',
                        borderRadius: '6px',
                        border: '1px solid #ccc',
                        boxSizing: 'border-box',
                      }}
                      placeholder="Ex.: dinâmica aplicada, aluno com limitação, etc."
                    />
                    <div style={{ fontSize: '11px', color: '#888', marginTop: '4px', textAlign: 'right' }}>
                      {observacaoTexto.trim().length}/{MAX_OBSERVACAO_AULA_CHARS}
                    </div>
                    <button
                      type="button"
                      onClick={handleSalvarObservacaoAula}
                      disabled={savingObservacao}
                      style={{
                        marginTop: '8px',
                        padding: '8px 16px',
                        background: '#1a7591',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '6px',
                        cursor: savingObservacao ? 'wait' : 'pointer',
                        opacity: savingObservacao ? 0.7 : 1,
                      }}
                    >
                      {savingObservacao ? 'Salvando...' : 'Salvar observação'}
                    </button>
                  </>
                ) : (
                  <p style={{ fontSize: '14px', color: '#444', whiteSpace: 'pre-wrap' }}>
                    {observacaoMeta?.texto?.trim()
                      ? observacaoMeta.texto
                      : 'Nenhuma observação registrada para hoje.'}
                  </p>
                )}
                {observacaoMeta?.autor_nome && observacaoMeta?.texto?.trim() ? (
                  <p style={{ fontSize: '12px', color: '#888', marginTop: '8px' }}>
                    Por {observacaoMeta.autor_nome}
                    {observacaoMeta.atualizado_em
                      ? ` · ${formatApiDateTimeDisplay(observacaoMeta.atualizado_em)}`
                      : ''}
                  </p>
                ) : null}
              </div>
              {loadingPresenca ? (
                <p style={styles.noData}>Carregando alunos...</p>
              ) : alunosPresenca.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {alunosPresenca.map(aluno => {
                    const isAulaExperimental = aluno.tipo === 'aula_experimental';
                    const isWellhub = aluno.tipo === 'wellhub' || aluno.tipo === 'wellhub_avulso';
                    return (
                      <div key={aluno.id} style={{
                        ...styles.checkboxContainer,
                        opacity: aluno.presenca_confirmada ? 0.7 : 1,
                        backgroundColor: isWellhub
                          ? '#e8f5e9'
                          : isAulaExperimental
                            ? '#fff8e1'
                            : (aluno.checkin_realizado ? '#f0f8ff' : '#fff8f0')
                      }}>
                        <input
                          type="checkbox"
                          id={`aluno-${aluno.id}`}
                          checked={presencas[String(aluno.id)] || false}
                          onChange={e => handlePresencaChange(aluno.id, e.target.checked)}
                          disabled={aluno.presenca_confirmada}
                          style={styles.checkbox}
                          aria-label={`Presença: ${aluno.nome || ''}`}
                        />
                        <label
                          htmlFor={`aluno-${aluno.id}`}
                          style={{
                            ...styles.checkboxLabel,
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            cursor: aluno.presenca_confirmada ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <span style={isWellhub ? { color: '#2e7d32', fontWeight: 600 } : undefined}>
                            {aluno.nome || `${aluno.first_name || ''} ${aluno.last_name || ''}`.trim()}
                            {!isWellhub && aluno.username ? ` (${aluno.username})` : ''}
                          </span>
                          <span style={{
                            fontSize: '11px',
                            padding: '2px 6px',
                            borderRadius: 3,
                            backgroundColor: aluno.presenca_confirmada
                              ? '#4caf50'
                              : isWellhub
                                ? '#2e7d32'
                                : isAulaExperimental
                                  ? '#ff9800'
                                  : (aluno.checkin_realizado ? '#2196f3' : '#ff9800'),
                            color: 'white'
                          }}>
                            {aluno.tipo === 'wellhub_avulso'
                              ? `Wellhub sem reserva${aluno.checkin_horario ? ` · ${aluno.checkin_horario}` : ''}`
                              : aluno.presenca_confirmada
                              ? '✅ Confirmada'
                              : isWellhub
                                ? 'Wellhub'
                                : isAulaExperimental
                                  ? 'Aula experimental'
                                  : aluno.checkin_realizado
                                    ? 'Check-in no app'
                                    : 'Sem check-in no app'}
                          </span>
                        </label>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p style={styles.noData}>Nenhum aluno encontrado nesta turma.</p>
              )}
            </div>

            <div style={{ marginTop: '24px', display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={fecharModalPresenca}
                style={styles.cancelButton}
              >
                Cancelar
              </button>
              <button
                onClick={handleRegistrarPresenca}
                disabled={!Object.values(presencas).some(v => v === true)}
                style={{
                  ...styles.actionButton,
                  opacity: !Object.values(presencas).some(v => v === true) ? 0.5 : 1
                }}
              >
                Registrar Presença
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { styles };
export default DashboardProfessor;