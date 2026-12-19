import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api, { mediaProfileBackgroundImageUrl } from '../services/api';
import CadastroUsuario from '../pages/CadastroUsuario';
import ControleFinanceiro from '../pages/ControleFinanceiro';
import RelatoriosGerente from '../pages/RelatoriosGerente';
import CadastroCentroTreinamento from '../pages/CadastroCentroTreinamento';
import CadastroTurmas from '../pages/CadastroTurmas';
import GerenciarCandidaturasTrabalho from '../pages/GerenciarCandidaturasTrabalho';
import GerenciarCadastrosWellhub from '../pages/GerenciarCadastrosWellhub';
import PainelGerenteIndicadores from '../components/PainelGerenteIndicadores';
import TopicoExpansivel from '../components/TopicoExpansivel';
import DesafioGerente from '../components/DesafioGerente';
import TorneiosGerente from '../components/TorneiosGerente';
// Nova UI somente do gerente: CSS escopado em .gerente-ui (raiz deste
// dashboard). Aluno/professor não recebem a classe nem são alterados.
import './DashboardGerente.css';
import { NAVBAR_HEIGHT_CSS } from '../constants/layout';
import {
  apiDateToInputDate,
  formatApiDateDisplay,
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
    gap: '16px',
    marginBottom: '20px'
  },
  statCard: {
    backgroundColor: 'white',
    padding: '20px',
    borderRadius: '16px',
    boxShadow: '0 1px 2px rgba(8,47,62,0.05), 0 8px 24px -16px rgba(8,47,62,0.22)',
    border: '1px solid #dce6e9',
    textAlign: 'left'
  },
  statTitle: {
    fontSize: '12px',
    color: '#5d747d',
    marginBottom: '6px',
    textTransform: 'uppercase',
    letterSpacing: '0.04em',
    fontWeight: 600
  },
  statValue: {
    fontSize: '30px',
    fontWeight: 800,
    color: '#12262e',
    marginBottom: '2px',
    lineHeight: 1.1
  },
  statValueSuccess: {
    fontSize: '30px',
    fontWeight: 800,
    color: '#177a4c',
    marginBottom: '2px',
    lineHeight: 1.1
  },
  statValueDanger: {
    fontSize: '30px',
    fontWeight: 800,
    color: '#b3372a',
    marginBottom: '2px',
    lineHeight: 1.1
  },
  statSubtitle: {
    fontSize: '13px',
    color: '#5d747d'
  },
  form: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
    gap: '20px'
  },
  formGroup: {
    display: 'flex',
    flexDirection: 'column',
    gap: '8px'
  },
  label: {
    fontSize: '14px',
    color: '#33525e',
    fontWeight: 600
  },
  input: {
    padding: '11px 14px',
    border: '1.5px solid #dce6e9',
    borderRadius: '11px',
    backgroundColor: '#fbfdfe',
    color: '#12262e',
    fontSize: '16px',
    transition: 'border-color 0.15s ease'
  },
  textarea: {
    padding: '12px 14px',
    border: '1.5px solid #dce6e9',
    borderRadius: '11px',
    backgroundColor: '#fbfdfe',
    color: '#12262e',
    fontSize: '16px',
    resize: 'vertical',
    minHeight: '100px'
  },
  buttonGroup: {
    display: 'flex',
    gap: '12px',
    marginTop: '20px',
    flexWrap: 'nowrap',
    overflowX: 'auto'
  },
  primaryButton: {
    backgroundColor: '#1a7591',
    color: 'white',
    border: 'none',
    borderRadius: '11px',
    padding: '10px 18px',
    fontSize: '14px',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.3s ease'
  },
  secondaryButton: {
    backgroundColor: '#e3eff3',
    color: '#0f556e',
    border: 'none',
    borderRadius: '11px',
    padding: '10px 18px',
    fontSize: '14px',
    fontWeight: 700,
    cursor: 'pointer',
    transition: 'all 0.3s ease'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    marginTop: '20px'
  },
  th: {
    backgroundColor: '#e3eff3',
    padding: '12px',
    textAlign: 'left',
    fontWeight: 700,
    fontSize: '12px',
    letterSpacing: '0.04em',
    textTransform: 'uppercase',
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
    backgroundColor: '#e2f3e9',
    color: '#177a4c'
  },
  statusInactive: {
    backgroundColor: '#fbe7e3',
    color: '#b3372a'
  },
  error: {
    backgroundColor: '#fbe7e3',
    color: '#b3372a',
    padding: '16px',
    borderRadius: '12px',
    marginBottom: '20px'
  },
  success: {
    backgroundColor: '#e2f3e9',
    color: '#177a4c',
    padding: '16px',
    borderRadius: '12px',
    marginBottom: '20px'
  },
  noData: {
    textAlign: 'center',
    color: '#666',
    padding: '40px',
    fontSize: '16px'
  },
  activityItem: {
    padding: '12px',
    borderBottom: '1px solid #e7eef0',
    display: 'flex',
    alignItems: 'center',
    gap: '12px'
  },
  activityIcon: {
    fontSize: '20px'
  },
  activityContent: {
    flex: 1
  },
  activityDescription: {
    fontSize: '14px',
    color: '#333',
    marginBottom: '4px'
  },
  activityDate: {
    fontSize: '12px',
    color: '#999'
  },
  actionButton: {
    backgroundColor: '#1a7591',
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    padding: '6px 12px',
    fontSize: '12px',
    cursor: 'pointer',
    transition: 'background-color 0.3s ease'
  },
  modalOverlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.45)',
    zIndex: 2000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '20px',
    boxSizing: 'border-box',
  },
  modalBox: {
    backgroundColor: 'white',
    borderRadius: '20px',
    maxWidth: '480px',
    width: '100%',
    maxHeight: '75vh',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 12px 40px rgba(0,0,0,0.15)',
  },
  modalHeader: {
    padding: '16px 20px',
    borderBottom: '1px solid #eee',
    fontWeight: 800,
    color: '#12262e',
    fontSize: '18px',
  },
  modalBody: {
    padding: '12px 20px 20px',
    overflowY: 'auto',
    flex: 1,
  },
  modalCloseBtn: {
    marginTop: '12px',
    width: '100%',
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid #ccc',
    backgroundColor: '#f5f5f5',
    cursor: 'pointer',
    fontSize: '15px',
    fontWeight: '600',
    color: '#333',
  },
  listaInativoItem: {
    padding: '10px 0',
    borderBottom: '1px solid #f0f0f0',
    fontSize: '15px',
    color: '#333',
  },
  listaInativoMotivo: {
    fontSize: '12px',
    color: '#888',
    marginTop: '4px',
  },
};

function formatDateOnly(dateString) {
  if (!dateString) return '-';
  return formatApiDateDisplay(dateString) || '-';
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
}

function DashboardGerente({ user }) {
  const { isMobile, isTablet } = useResponsive();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeSection, setActiveSection] = useState(() => searchParams.get('section') || 'dashboard');
  const [centroTurmasId, setCentroTurmasId] = useState(() => searchParams.get('centro') || null);
  const [stats, setStats] = useState({
    alunosAtivos: 0,
    alunosInativos: 0,
    professores: 0,
    mensalidadesPendentes: 0,
    mensalidadesAtrasadasMesCorrente: 0,
    mensalidadesAtrasadasMais30Dias: 0,
    mensalidadesPagas: 0,
    precadastros: 0,
    aulasExperimentaisFuturas: 0,
    aulasExperimentaisOcorridas: 0,
    aulasExperimentaisFuturasNomes: [],
    aulasExperimentaisOcorridasNomes: [],
    mensalidadesAtrasadasMesCorrenteNomes: [],
    mensalidadesAtrasadasMais30DiasNomes: [],
    turmas: [],
    parqRespondidos: 0,
    parqRespondidosNomes: [],
    parqNaoRespondidos: 0,
    parqNaoRespondidosNomes: [],
    parqComRespostaSim: 0,
    parqComRespostaSimNomes: [],
  });
  const [recentActivities, setRecentActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [gerente, setGerente] = useState(null);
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
  const [fotoPerfil, setFotoPerfil] = useState(null);
  const [fotoPreview, setFotoPreview] = useState(null);
  const [uploadingFoto, setUploadingFoto] = useState(false);
  const [showModalInativos, setShowModalInativos] = useState(false);
  const [listaInativos, setListaInativos] = useState([]);
  const [loadingListaInativos, setLoadingListaInativos] = useState(false);
  const [erroListaInativos, setErroListaInativos] = useState('');
  const [showModalListaNomes, setShowModalListaNomes] = useState(false);
  const [tituloModalListaNomes, setTituloModalListaNomes] = useState('');
  const [listaModalNomes, setListaModalNomes] = useState([]);
  const navigate = useNavigate();
  const prevActiveSectionRef = useRef(null);

  const abrirTurmasCentro = (centroId) => {
    setCentroTurmasId(String(centroId));
    setActiveSection('centros');
    setSearchParams({ section: 'centros', centro: String(centroId) }, { replace: true });
  };

  const voltarListaCentros = () => {
    setCentroTurmasId(null);
    setActiveSection('centros');
    setSearchParams({ section: 'centros' }, { replace: true });
  };

  const abrirModalAlunosInativos = async () => {
    setErroListaInativos('');
    setShowModalInativos(true);
    setLoadingListaInativos(true);
    setListaInativos([]);
    try {
      const { data } = await api.get('funcionarios/painel-gerente/alunos-inativos/');
      setListaInativos(Array.isArray(data.alunos) ? data.alunos : []);
    } catch (e) {
      setErroListaInativos(
        e.response?.data?.error || 'Não foi possível carregar a lista de alunos.'
      );
    } finally {
      setLoadingListaInativos(false);
    }
  };

  const abrirModalListaNomes = (titulo, nomes) => {
    setTituloModalListaNomes(titulo);
    setListaModalNomes(Array.isArray(nomes) ? nomes : []);
    setShowModalListaNomes(true);
  };

  const fetchDashboardData = useCallback(async (options = {}) => {
    const silent = Boolean(options.silent);
    try {
      if (!silent) {
        setLoading(true);
        setError(null);
      }

      const token = localStorage.getItem('token');

      if (!user || !token) {
        navigate('/login');
        return;
      }

      if (user.tipo !== 'gerente') {
        setError('Você não tem permissão para acessar esta página.');
        navigate('/dashboard');
        return;
      }

      const response = await api.get('funcionarios/painel-gerente/');
      if (!response.data) {
        throw new Error('Dados não recebidos da API');
      }

      setStats({
        alunosAtivos: response.data.alunos_ativos || 0,
        alunosInativos: response.data.alunos_inativos || 0,
        professores: response.data.professores || 0,
        mensalidadesPendentes: response.data.mensalidades_pendentes || 0,
        mensalidadesAtrasadasMesCorrente: response.data.mensalidades_atrasadas_mes_corrente || 0,
        mensalidadesAtrasadasMais30Dias: response.data.mensalidades_atrasadas_mais_30_dias || 0,
        mensalidadesPagas: response.data.mensalidades_pagas || 0,
        precadastros: response.data.precadastros || 0,
        aulasExperimentaisFuturas: response.data.aulas_experimentais_futuras || 0,
        aulasExperimentaisOcorridas: response.data.aulas_experimentais_ocorridas || 0,
        aulasExperimentaisFuturasNomes: response.data.aulas_experimentais_futuras_nomes || [],
        aulasExperimentaisOcorridasNomes: response.data.aulas_experimentais_ocorridas_nomes || [],
        mensalidadesAtrasadasMesCorrenteNomes:
          response.data.mensalidades_atrasadas_mes_corrente_nomes || [],
        mensalidadesAtrasadasMais30DiasNomes:
          response.data.mensalidades_atrasadas_mais_30_dias_nomes || [],
        parqRespondidos: response.data.parq_respondidos ?? 0,
        parqRespondidosNomes: response.data.parq_respondidos_nomes || [],
        parqNaoRespondidos: response.data.parq_nao_respondidos ?? 0,
        parqNaoRespondidosNomes: response.data.parq_nao_respondidos_nomes || [],
        parqComRespostaSim: response.data.parq_com_resposta_sim ?? 0,
        parqComRespostaSimNomes: response.data.parq_com_resposta_sim_nomes || [],
        turmas: response.data.turmas || []
      });

      setRecentActivities(response.data.atividades_recentes || []);

      // Dados do gerente vêm no mesmo payload - evita chamada duplicada
      setGerente(response.data);
      setForm({
        first_name: response.data.first_name || '',
        last_name: response.data.last_name || '',
        email: response.data.email || '',
        telefone: response.data.telefone || '',
        endereco: response.data.endereco || '',
        data_nascimento: apiDateToInputDate(response.data.data_nascimento || '') || ''
      });

    } catch (error) {
      if (error.response?.status === 403) {
        setError('Você não tem permissão para acessar esta página.');
        navigate('/dashboard');
      } else if (error.response?.status === 401) {
        setError('Sua sessão expirou. Por favor, faça login novamente.');
        navigate('/login');
      } else if (!silent) {
        setError(error.response?.data?.error || 'Erro ao carregar dados do dashboard. Por favor, tente novamente.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [user, navigate]);

  useEffect(() => {
    const token = localStorage.getItem('token');

    if (!user || !token) {
      navigate('/login');
      return;
    }

    if (user.tipo !== 'gerente') {
      navigate('/dashboard');
      return;
    }

    fetchDashboardData();
  }, [user, navigate, fetchDashboardData]);

  useEffect(() => {
    const prev = prevActiveSectionRef.current;
    prevActiveSectionRef.current = activeSection;
    if (
      prev != null &&
      activeSection === 'dashboard' &&
      prev !== 'dashboard' &&
      user?.tipo === 'gerente'
    ) {
      fetchDashboardData({ silent: true });
    }
  }, [activeSection, user, fetchDashboardData]);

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
      
      await api.put(`usuarios/${gerente.id}/`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      setSuccess('Foto de perfil atualizada com sucesso!');
      setFotoPerfil(null);
      setFotoPreview(null);
      
      // Atualizar dados do gerente com timestamp para forçar reload da imagem
      const resp = await api.get(`usuarios/${gerente.id}/`);
      const gerenteAtualizado = {
        ...resp.data,
        _photoTimestamp: Date.now() // Cache-bust para forçar reload da foto
      };
      setGerente(gerenteAtualizado);
      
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

  const handleEdit = () => {
    setEditMode(true);
    setSuccess('');
    setErro('');
  };

  const handleCancel = () => {
    setEditMode(false);
    setForm({
      first_name: gerente?.first_name || '',
      last_name: gerente?.last_name || '',
      email: gerente?.email || '',
      telefone: gerente?.telefone || '',
      endereco: gerente?.endereco || '',
      data_nascimento: apiDateToInputDate(gerente?.data_nascimento || '') || ''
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
      const resp = await api.put('funcionarios/atualizar-dados-gerente/', {
        ...form,
        data_nascimento: inputDateToApiDate(form.data_nascimento) || form.data_nascimento,
      });
      setGerente(resp.data);
      setEditMode(false);
      setSuccess('Dados atualizados com sucesso!');
    } catch (err) {
      setErro('Erro ao atualizar dados.');
    }
  };

  const handleRetry = () => {
    fetchDashboardData();
  };

  const renderDashboard = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>📊</span>
        Dashboard
      </h2>
      
      <TopicoExpansivel
        titulo="Indicadores"
        icone="📊"
        descricao="Alunos, professores, mensalidades e pré-cadastros"
        inicialmenteAberto
      >
      <div className="gerente-stats" style={styles.statsGrid}>
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Alunos</div>
          <div style={styles.statValueSuccess}>{stats.alunosAtivos}</div>
          <div style={styles.statSubtitle}>Ativos</div>
          <div
            role="button"
            tabIndex={0}
            onClick={abrirModalAlunosInativos}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                abrirModalAlunosInativos();
              }
            }}
            style={{
              ...styles.statSubtitle,
              marginTop: 4,
              cursor: 'pointer',
              color: '#1a7591',
              textDecoration: 'underline',
              fontWeight: 600,
            }}
            title="Clique para ver os nomes dos alunos inativos"
          >
            {stats.alunosInativos} inativos
          </div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Professores</div>
          <div style={styles.statValue}>{stats.professores}</div>
          <div style={styles.statSubtitle}>Total de professores</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Turmas</div>
          <div style={styles.statValue}>{Array.isArray(stats.turmas) ? stats.turmas.length : 0}</div>
          <div style={styles.statSubtitle}>Total de turmas</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Mensalidades Pendentes</div>
          <div style={styles.statValueDanger}>{stats.mensalidadesPendentes}</div>
          <div style={styles.statSubtitle}>Mês corrente</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Mensalidades Atrasadas</div>
          <div
            style={{
              ...styles.statValueDanger,
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes(
                  'Mensalidades atrasadas — mês corrente',
                  stats.mensalidadesAtrasadasMesCorrenteNomes
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes(
                    'Mensalidades atrasadas — mês corrente',
                    stats.mensalidadesAtrasadasMesCorrenteNomes
                  );
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
              }}
              title="Ver nomes dos alunos (mês corrente)"
            >
              {stats.mensalidadesAtrasadasMesCorrente}
            </span>
            <span aria-hidden="true">/</span>
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes(
                  'Mensalidades atrasadas — vencimento há mais de 30 dias',
                  stats.mensalidadesAtrasadasMais30DiasNomes
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes(
                    'Mensalidades atrasadas — vencimento há mais de 30 dias',
                    stats.mensalidadesAtrasadasMais30DiasNomes
                  );
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
              }}
              title="Ver nomes dos alunos (+30 dias)"
            >
              {stats.mensalidadesAtrasadasMais30Dias}
            </span>
          </div>
          <div style={styles.statSubtitle}>Mês corrente / +30 dias</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Mensalidades Pagas</div>
          <div style={styles.statValueSuccess}>{stats.mensalidadesPagas}</div>
          <div style={styles.statSubtitle}>Mês corrente</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Pré-cadastros</div>
          <div style={styles.statValue}>{stats.precadastros}</div>
          <div style={styles.statSubtitle}>Aguardando aprovação</div>
        </div>
        
        <div style={styles.statCard}>
          <div style={styles.statTitle}>Aulas Experimentais</div>
          <div
            style={{
              ...styles.statValue,
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes(
                  'Aulas experimentais futuras',
                  stats.aulasExperimentaisFuturasNomes
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes(
                    'Aulas experimentais futuras',
                    stats.aulasExperimentaisFuturasNomes
                  );
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
              }}
              title="Ver nomes completos dos pré-cadastros (futuras)"
            >
              {stats.aulasExperimentaisFuturas}
            </span>
            <span aria-hidden="true">/</span>
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes(
                  'Aulas experimentais já realizadas',
                  stats.aulasExperimentaisOcorridasNomes
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes(
                    'Aulas experimentais já realizadas',
                    stats.aulasExperimentaisOcorridasNomes
                  );
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
              }}
              title="Ver nomes completos dos pré-cadastros (já ocorreram)"
            >
              {stats.aulasExperimentaisOcorridas}
            </span>
          </div>
          <div style={styles.statSubtitle}>Futuras / Já ocorreram</div>
        </div>

        <div style={styles.statCard}>
          <div style={styles.statTitle}>PAR-Q</div>
          <div style={{ ...styles.statSubtitle, marginBottom: 8 }}>
            Alunos ativos no sistema — questionário de aptidão para atividade física
          </div>
          <div
            style={{
              ...styles.statValue,
              display: 'flex',
              alignItems: 'baseline',
              justifyContent: 'center',
              gap: 6,
              flexWrap: 'wrap',
            }}
          >
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes('PAR-Q — respondidos', stats.parqRespondidosNomes)
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes('PAR-Q — respondidos', stats.parqRespondidosNomes);
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
              }}
              title="Ver alunos com PAR-Q preenchido"
            >
              {stats.parqRespondidos}
            </span>
            <span aria-hidden="true">/</span>
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes('PAR-Q — não respondidos', stats.parqNaoRespondidosNomes)
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes('PAR-Q — não respondidos', stats.parqNaoRespondidosNomes);
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
              }}
              title="Ver alunos sem PAR-Q preenchido"
            >
              {stats.parqNaoRespondidos}
            </span>
            <span aria-hidden="true">/</span>
            <span
              role="button"
              tabIndex={0}
              onClick={() =>
                abrirModalListaNomes(
                  'PAR-Q — pelo menos uma resposta “sim”',
                  stats.parqComRespostaSimNomes
                )
              }
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  abrirModalListaNomes(
                    'PAR-Q — pelo menos uma resposta “sim”',
                    stats.parqComRespostaSimNomes
                  );
                }
              }}
              style={{
                cursor: 'pointer',
                textDecoration: 'underline',
                fontWeight: 700,
                color: '#c62828',
              }}
              title="Ver alunos com alguma resposta positiva no PAR-Q"
            >
              {stats.parqComRespostaSim}
            </span>
          </div>
          <div style={styles.statSubtitle}>Respondidos / Não respondidos / Com “sim”</div>
        </div>
      </div>

      </TopicoExpansivel>

      {/* Precisa de atenção + Ocupação das turmas ficam no Dashboard;
          a Receita Mensal fica na aba Relatórios (renderRelatorios). */}
      <PainelGerenteIndicadores
        variante="dashboard"
        onAbrirSecao={(secao) => {
          // "Turmas cheias" abre a lista de centros, não o último centro aberto.
          // Sem reescrever a query string: mudar a busca recria o `user` no
          // ProtectedRoute e o dashboard recarregaria com tela de loading.
          if (secao === 'centros') {
            setCentroTurmasId(null);
          }
          setActiveSection(secao);
        }}
      />

      <TopicoExpansivel
        titulo="Atividades Recentes"
        icone="📈"
        descricao="Últimas movimentações registradas no sistema"
      >
      <div>
        
        {recentActivities.length === 0 ? (
          <p style={styles.noData}>Nenhuma atividade recente.</p>
        ) : (
          <div>
            {recentActivities.map(activity => (
              <div key={activity.id} style={styles.activityItem}>
                <div style={styles.activityIcon}>
                  {activity.type === 'aluno' ? '👤' : activity.type === 'precadastro' ? '📝' : '💰'}
                </div>
                <div style={styles.activityContent}>
                  <div style={styles.activityDescription}>
                    {activity.description}
                  </div>
                  <div style={styles.activityDate}>
                    {formatDateOnly(activity.data)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      </TopicoExpansivel>
    </div>
  );

  const renderMeuPerfil = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>👤</span>
        Meu Perfil
      </h2>
      
      <TopicoExpansivel
        titulo="Foto de Perfil"
        icone="📷"
        descricao="Foto exibida no painel do gerente"
        inicialmenteAberto
      >
      <div>
        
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
              border: '3px solid #E0CC98',
              overflow: 'hidden',
              backgroundImage: mediaProfileBackgroundImageUrl(gerente?.foto_perfil, gerente?._photoTimestamp),
              backgroundSize: 'cover',
              backgroundPosition: 'center'
            }}>
              {!gerente?.foto_perfil && getInitials(`${gerente?.first_name} ${gerente?.last_name}`)}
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
      </div>
      </TopicoExpansivel>

      <TopicoExpansivel
        titulo="Dados pessoais"
        icone="👤"
        descricao="Nome, contato e endereço do gerente"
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
              {gerente?.first_name} {gerente?.last_name}
            </div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Email</label>
            <div style={styles.input}>{gerente?.email}</div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Telefone</label>
            <div style={styles.input}>{gerente?.telefone}</div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Endereço</label>
            <div style={styles.input}>{gerente?.endereco || '-'}</div>
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Data de Nascimento</label>
            <div style={styles.input}>
              {gerente?.data_nascimento
                ? formatDateOnly(gerente.data_nascimento)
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

  const renderUsuarios = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>👥</span>
        Gestão de Usuários
      </h2>
      <CadastroUsuario styles={styles} onUserChange={fetchDashboardData} />
    </div>
  );

  const renderCentros = () => (
    <div>
      {centroTurmasId ? (
        <CadastroTurmas
          centroId={centroTurmasId}
          styles={styles}
          onVoltar={voltarListaCentros}
        />
      ) : (
        <>
          <h2 style={styles.contentTitle}>
            <span>🏢</span>
            Centros de Treinamento
          </h2>
          <CadastroCentroTreinamento styles={styles} onAbrirTurmas={abrirTurmasCentro} />
        </>
      )}
    </div>
  );

  const renderFinanceiro = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>💰</span>
        Controle Financeiro
      </h2>
      <ControleFinanceiro user={user} onDataChange={fetchDashboardData} />
    </div>
  );

  const renderRelatorios = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>📑</span>
        Relatórios
      </h2>
      {/* Aba Relatórios em tópicos expansíveis (Renato, 2026-12-18):
          Receita Mensal é o primeiro tópico e já vem expandido; os demais
          (dentro de RelatoriosGerente) começam retraídos. */}
      <TopicoExpansivel
        titulo="Receita Mensal"
        icone="💵"
        descricao="Mensalidades pagas nos últimos 6 meses"
        inicialmenteAberto
      >
        <PainelGerenteIndicadores variante="relatorios" ocultarTitulo />
      </TopicoExpansivel>
      <RelatoriosGerente user={user} />
    </div>
  );

  const renderCandidatosTrabalho = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>📋</span>
        Candidatos — Trabalhe conosco
      </h2>
      <GerenciarCandidaturasTrabalho />
    </div>
  );

  const renderWellhub = () => (
    <div>
      <h2 style={styles.contentTitle}>
        <span>🏐</span>
        Cadastros Wellhub
      </h2>
      <GerenciarCadastrosWellhub />
    </div>
  );

  if (loading) return <div className="gerente-ui" style={styles.container}>Carregando...</div>;
  if (error) {
    return (
      <div className="gerente-ui" style={styles.container}>
        <div style={styles.error}>
          <h3>Erro ao carregar dados</h3>
          <p>{error}</p>
          <button 
            onClick={handleRetry}
            style={styles.primaryButton}
          >
            Tentar Novamente
          </button>
        </div>
      </div>
    );
  }

  // Estilos responsivos dinâmicos
  const responsiveStyles = {
    container: {
      ...styles.container,
      flexDirection: isMobile ? 'column' : 'row'
    },
    sidebar: {
      ...styles.sidebar,
      width: isMobile ? '100%' : (isTablet ? '240px' : '248px'),
      height: isMobile ? 'auto' : `calc(100vh - ${NAVBAR_HEIGHT_CSS})`,
      position: isMobile ? 'relative' : 'fixed',
      top: isMobile ? 'auto' : NAVBAR_HEIGHT_CSS,
      marginBottom: isMobile ? '0' : '0',
      boxShadow: isMobile ? 'none' : styles.sidebar.boxShadow,
      borderBottom: isMobile ? '1px solid #dce6e9' : 'none'
    },
    mainContent: {
      ...styles.mainContent,
      marginLeft: isMobile ? '0' : (isTablet ? '240px' : '248px'),
      padding: isMobile ? '14px' : '26px'
    }
  };

  const cabecalhosSecao = {
    dashboard: [`Olá, ${gerente?.first_name || 'gerente'}`, 'O CT Supera hoje, em números.'],
    perfil: ['Meu Perfil', 'Seus dados e foto de perfil.'],
    usuarios: ['Gestão de Usuários', 'Alunos, professores, pré-cadastros e aprovações.'],
    'candidatos-trabalho': ['Trabalhe conosco', 'Candidaturas recebidas pelo site.'],
    wellhub: ['Wellhub', 'Cadastros e check-ins Wellhub.'],
    centros: ['Centros de Treinamento', 'Estrutura, turmas e ocupação.'],
    relatorios: ['Relatórios', 'Receita mensal, relatórios em PDF, presenças e observações.'],
    financeiro: ['Controle Financeiro', 'Mensalidades, cobranças e recebimentos.'],
    pontuacao: ['Desafio CT Supera', 'Pontuação, rankings e prêmios.'],
    torneios: ['Torneios', 'Criação dos eventos, inscrições, valores e regras.'],
  };
  const [tituloSecao, subtituloSecao] =
    cabecalhosSecao[activeSection] || cabecalhosSecao.dashboard;
  const dataHoje = new Date().toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  return (
    <div className="gerente-ui" style={responsiveStyles.container}>
      {/* Sidebar clara da nova UI (somente gerente) */}
      <div className="gerente-sidebar" style={responsiveStyles.sidebar}>
        <div className="gerente-brand" style={styles.brand}>
          <svg width="40" height="40" viewBox="0 0 48 48" aria-hidden="true" style={{ flexShrink: 0 }}>
            <circle cx="24" cy="24" r="22" fill="#E0CC98" />
            <path d="M4 18c8 5 14 5 20 0s12-5 20 0M4 30c8-5 14-5 20 0s12 5 20 0M24 2v44" fill="none" stroke="#0d4256" strokeWidth="3" />
          </svg>
          <div>
            <div style={styles.brandName}>CT SUPERA</div>
            <div style={styles.brandSub}>Vôlei de praia</div>
          </div>
        </div>
        <div className="gerente-nav-label" style={styles.navLabel}>Gestão</div>
        <nav className="gerente-nav" aria-label="Navegação do gerente">
          <div
            className="gerente-menu-item"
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
            className="gerente-menu-item"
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
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'usuarios' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('usuarios')}
          >
            <span style={styles.menuIcon}>👥</span>
            <span style={styles.menuItemLabel}>Gestão de Usuários</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'candidatos-trabalho' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('candidatos-trabalho')}
            title="Candidaturas Trabalhe conosco"
          >
            <span style={styles.menuIcon}>📋</span>
            <span style={styles.menuItemLabel}>Trabalhe conosco</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'wellhub' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('wellhub')}
            title="Cadastros Wellhub"
          >
            <span style={styles.menuIcon}>🏐</span>
            <span style={styles.menuItemLabel}>Wellhub</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'centros' && styles.activeMenuItem)
            }}
            onClick={() => {
              setActiveSection('centros');
              setCentroTurmasId(null);
              setSearchParams({ section: 'centros' }, { replace: true });
            }}
            title="Centros de Treinamento"
          >
            <span style={styles.menuIcon}>🏢</span>
            <span style={styles.menuItemLabel}>Centros de Treinamento</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'relatorios' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('relatorios')}
            title="Relatórios PDF, presenças e observações"
          >
            <span style={styles.menuIcon}>📑</span>
            <span style={styles.menuItemLabel}>Relatórios</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'financeiro' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('financeiro')}
          >
            <span style={styles.menuIcon}>💰</span>
            <span style={styles.menuItemLabel}>Controle Financeiro</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'pontuacao' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('pontuacao')}
            title="Desafio CT Supera: pontuação, rankings e prêmios"
          >
            <span style={styles.menuIcon}>🏆</span>
            <span style={styles.menuItemLabel}>Desafio CT Supera</span>
          </div>
          <div
            className="gerente-menu-item"
            style={{
              ...styles.menuItem,
              ...(activeSection === 'torneios' && styles.activeMenuItem)
            }}
            onClick={() => setActiveSection('torneios')}
            title="Torneios: criação, inscrições, valores e regras"
          >
            <span style={styles.menuIcon}>🎾</span>
            <span style={styles.menuItemLabel}>Torneios</span>
          </div>
        </nav>

        <div className="gerente-profile" style={styles.profileSection}>
          <div style={{
            ...styles.profilePhoto,
            backgroundImage: mediaProfileBackgroundImageUrl(gerente?.foto_perfil, gerente?._photoTimestamp),
            backgroundSize: 'cover',
            backgroundPosition: 'center'
          }}>
            {!gerente?.foto_perfil && getInitials(`${gerente?.first_name} ${gerente?.last_name}`)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={styles.profileName}>
              {gerente?.first_name} {gerente?.last_name}
            </div>
            <div style={styles.profileStatus}>
              <span>Gerente</span>
              <span style={{
                ...styles.statusBadge,
                ...(gerente?.ativo ? styles.statusActive : styles.statusInactive)
              }}>
                {gerente?.ativo ? 'Ativo' : 'Inativo'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="gerente-main" style={responsiveStyles.mainContent}>
        {/* Saudação clara e legível da prévia aprovada */}
        <div className="gerente-page-head" style={styles.pageHead}>
          <div>
            <h1 style={styles.pageHeadTitle}>{tituloSecao}</h1>
            <p style={styles.pageHeadSub}>{subtituloSecao}</p>
          </div>
          <div className="gerente-head-date" style={styles.headDate}>{dataHoje}</div>
        </div>
        {erro && (
          <div style={styles.error}>
            {erro}
          </div>
        )}

        {success && <div style={styles.success}>{success}</div>}

        <div className="gerente-content" style={styles.contentArea}>
          {activeSection === 'dashboard' && renderDashboard()}
          {activeSection === 'perfil' && renderMeuPerfil()}
          {activeSection === 'usuarios' && renderUsuarios()}
          {activeSection === 'candidatos-trabalho' && renderCandidatosTrabalho()}
          {activeSection === 'wellhub' && renderWellhub()}
          {activeSection === 'centros' && renderCentros()}
          {activeSection === 'relatorios' && renderRelatorios()}
          {activeSection === 'financeiro' && renderFinanceiro()}
          {activeSection === 'pontuacao' && <DesafioGerente />}
          {activeSection === 'torneios' && <TorneiosGerente />}
        </div>
      </div>

      {showModalInativos && (
        <div
          style={styles.modalOverlay}
          onClick={() => setShowModalInativos(false)}
          role="presentation"
        >
          <div
            style={styles.modalBox}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-labelledby="modal-inativos-titulo"
          >
            <div id="modal-inativos-titulo" style={styles.modalHeader}>
              Alunos inativos
            </div>
            <div style={styles.modalBody}>
              {loadingListaInativos && <p style={{ color: '#666' }}>Carregando…</p>}
              {erroListaInativos && (
                <p style={{ color: '#c62828', margin: 0 }}>{erroListaInativos}</p>
              )}
              {!loadingListaInativos && !erroListaInativos && listaInativos.length === 0 && (
                <p style={{ color: '#666', margin: 0 }}>Nenhum aluno inativo neste critério.</p>
              )}
              {!loadingListaInativos &&
                !erroListaInativos &&
                listaInativos.map((a) => (
                  <div key={a.id} style={styles.listaInativoItem}>
                    <div>
                      {`${a.first_name || ''} ${a.last_name || ''}`.trim() || '—'}
                    </div>
                    {a.motivo ? (
                      <div style={styles.listaInativoMotivo}>{a.motivo}</div>
                    ) : null}
                  </div>
                ))}
              <button
                type="button"
                style={styles.modalCloseBtn}
                onClick={() => setShowModalInativos(false)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {showModalListaNomes && (
        <div
          style={styles.modalOverlay}
          onClick={() => setShowModalListaNomes(false)}
          role="presentation"
        >
          <div
            style={styles.modalBox}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-labelledby="modal-lista-nomes-titulo"
          >
            <div id="modal-lista-nomes-titulo" style={styles.modalHeader}>
              {tituloModalListaNomes}
            </div>
            <div style={styles.modalBody}>
              {listaModalNomes.length === 0 ? (
                <p style={{ color: '#666', margin: 0 }}>Nenhum registro nesta lista.</p>
              ) : (
                listaModalNomes.map((nome, idx) => (
                  <div key={`${nome}-${idx}`} style={styles.listaInativoItem}>
                    {nome}
                  </div>
                ))
              )}
              <button
                type="button"
                style={styles.modalCloseBtn}
                onClick={() => setShowModalListaNomes(false)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export { styles };
export default DashboardGerente;