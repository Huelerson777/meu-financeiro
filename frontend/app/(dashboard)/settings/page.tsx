'use client';

import { notifyAlert, confirmDialog } from '@/utils/notify';
import { notifyError } from '@/utils/error-message';
import { SkeletonRows } from '@/components/ui/skeleton';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { User, Lock, Palette, AlertTriangle, Tag, Plug } from 'lucide-react';
import { api } from '@/services/api';
import { useAuthStore } from '@/stores/auth-store';
import { Modal, ModalCloseButton } from '@/components/ui/modal';

import { PageTitle3D } from '@/components/three/page-title';
interface ConnectedApp {
  clientId: string;
  clientName: string | null;
  connectedAt: string;
  lastRenewedAt: string;
}

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');

interface CategoryItem {
  id: string;
  name: string;
  color: string;
  icon: string;
}

const extractList = (raw: any): CategoryItem[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.data)) return raw.data;
  if (Array.isArray(raw.items)) return raw.items;
  if (Array.isArray(raw.data?.items)) return raw.data.items;
  return [];
};

export default function SettingsPage() {
  const router = useRouter();
  const logout = useAuthStore((s) => s.logout);

  // Perfil
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  // Trocar o e-mail exige a senha atual (o backend recusa sem ela).
  const [originalEmail, setOriginalEmail] = useState('');
  const [profilePassword, setProfilePassword] = useState('');
  const emailChanged = !!originalEmail && email.trim().toLowerCase() !== originalEmail.trim().toLowerCase();

  // Senha
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Preferências
  const [theme, setTheme] = useState('system');
  const [currency, setCurrency] = useState('BRL');
  const [prefsSaving, setPrefsSaving] = useState(false);

  // Excluir conta
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');

  // Aplicativos conectados (acessos concedidos via MCP, ex: Claude)
  const [connectedApps, setConnectedApps] = useState<ConnectedApp[]>([]);
  const [appsLoading, setAppsLoading] = useState(true);

  const fetchConnectedApps = () => {
    setAppsLoading(true);
    api.get('/mcp/connections').then((res) => {
      const list = res.data?.data ?? res.data;
      setConnectedApps(Array.isArray(list) ? list : []);
    }).catch(() => setConnectedApps([])).finally(() => setAppsLoading(false));
  };

  const handleRevokeApp = async (app: ConnectedApp) => {
    const label = app.clientName || 'este aplicativo';
    if (!(await confirmDialog(`Revogar o acesso de ${label}? Ele deixa de consultar e lançar na sua conta na hora; pra voltar a usar, é só conectar de novo.`))) return;
    try {
      await api.delete(`/mcp/connections/${app.clientId}`);
      fetchConnectedApps();
    } catch (err) {
      notifyError(err, 'revogar o acesso');
    }
  };

  // Categorias
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [categoryColor, setCategoryColor] = useState('#3b82f6');
  const [categorySaving, setCategorySaving] = useState(false);

  const fetchCategories = () => {
    setCategoriesLoading(true);
    api.get('/categories').then((res) => {
      setCategories(extractList(res.data));
    }).catch(() => setCategories([])).finally(() => setCategoriesLoading(false));
  };

  useEffect(() => {
    api.get('/users/me').then((res) => {
      const user = res.data?.data ?? res.data;
      setName(user.name ?? '');
      setEmail(user.email ?? '');
      setOriginalEmail(user.email ?? '');
      setWhatsappNumber(user.whatsappNumber ?? '');
    }).catch(() => {});

    api.get('/settings').then((res) => {
      const settings = res.data?.data ?? res.data;
      setTheme(settings.theme ?? 'system');
      setCurrency(settings.currency ?? 'BRL');
    }).catch(() => {});

    fetchCategories();
    fetchConnectedApps();
  }, []);

  const handleOpenCreateCategory = () => {
    setEditingCategoryId(null);
    setCategoryName('');
    setCategoryColor('#3b82f6');
    setIsCategoryModalOpen(true);
  };

  const handleOpenEditCategory = (cat: CategoryItem) => {
    setEditingCategoryId(cat.id);
    setCategoryName(cat.name);
    setCategoryColor(cat.color || '#3b82f6');
    setIsCategoryModalOpen(true);
  };

  const handleSubmitCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setCategorySaving(true);
    try {
      const payload = { name: categoryName, color: categoryColor };
      if (editingCategoryId) {
        await api.patch(`/categories/${editingCategoryId}`, payload);
      } else {
        await api.post('/categories', payload);
      }
      setIsCategoryModalOpen(false);
      fetchCategories();
    } catch (err: any) {
      notifyError(err, 'salvar a categoria');
    } finally {
      setCategorySaving(false);
    }
  };

  const handleDeleteCategory = async (cat: CategoryItem) => {
    if (!(await confirmDialog(`Excluir a categoria "${cat.name}"? Lançamentos que já usam ela mantêm o valor, só ficam sem categoria.`))) return;
    try {
      await api.delete(`/categories/${cat.id}`);
      fetchCategories();
    } catch (err) {
      notifyError(err, 'excluir a categoria');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaving(true);
    try {
      await api.patch('/users/me', {
        name,
        email,
        whatsappNumber: whatsappNumber || undefined,
        ...(emailChanged ? { currentPassword: profilePassword } : {}),
      });
      setOriginalEmail(email.trim().toLowerCase());
      setEmail(email.trim().toLowerCase());
      setProfilePassword('');
      notifyAlert(emailChanged ? 'Perfil atualizado! Confirme o novo e-mail quando o app pedir.' : 'Perfil atualizado com sucesso!');
    } catch (err: any) {
      notifyError(err, 'atualizar o perfil');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordSaving(true);
    try {
      await api.patch('/users/me/password', { currentPassword, newPassword });
      notifyAlert('Senha alterada com sucesso!');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err: any) {
      notifyError(err, 'trocar a senha');
    } finally {
      setPasswordSaving(false);
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setPrefsSaving(true);
    try {
      await api.patch('/settings', { theme, currency });
      notifyAlert('Preferências salvas!');
    } catch (err: any) {
      notifyError(err, 'salvar as preferências');
    } finally {
      setPrefsSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    try {
      await api.delete('/users/me', { data: { password: deletePassword } });
      logout();
      router.replace('/login');
    } catch (err: any) {
      notifyError(err, 'excluir sua conta');
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageTitle3D kind="settings">Configurações</PageTitle3D>
      <p className="text-sm text-muted-foreground mt-1 mb-8">
        Gerencie seu perfil e preferências do sistema.
      </p>

      <div className="flex flex-col gap-6">
        {/* Perfil */}
        <div className="rounded-[1.75rem] bg-foreground/[0.03] p-6">
          <div className="flex items-center gap-2 mb-4">
            <User className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Perfil</h2>
          </div>
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="settings-f1" className="block text-sm font-medium mb-1">Nome</label>
              <input id="settings-f1"
                type="text" required value={name} onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label htmlFor="settings-f2" className="block text-sm font-medium mb-1">E-mail</label>
              <input id="settings-f2"
                type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            {emailChanged && (
              <div>
                <label htmlFor="profile-password" className="block text-sm font-medium mb-1">Senha atual</label>
                <input
                  id="profile-password"
                  type="password" autoComplete="current-password" required value={profilePassword} onChange={(e) => setProfilePassword(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  Pra trocar o e-mail, confirme sua senha. O novo endereço vai precisar ser verificado.
                </p>
              </div>
            )}
            <div>
              <label className="block text-sm font-medium mb-1">
                WhatsApp <span className="text-xs font-normal text-foreground">(pra lançar transações por mensagem)</span>
              </label>
              <input
                type="tel" placeholder="Ex: 5548999999999 (DDI+DDD+número, só dígitos)"
                value={whatsappNumber} onChange={(e) => setWhatsappNumber(e.target.value.replace(/\D/g, ''))}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit" disabled={profileSaving}
                className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
              >
                {profileSaving ? 'Salvando...' : 'Salvar Perfil'}
              </button>
            </div>
          </form>
        </div>

        {/* Trocar Senha */}
        <div className="rounded-[1.75rem] bg-foreground/[0.03] p-6">
          <div className="flex items-center gap-2 mb-4">
            <Lock className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Trocar Senha</h2>
          </div>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label htmlFor="settings-f3" className="block text-sm font-medium mb-1">Senha atual</label>
              <input id="settings-f3"
                type="password" autoComplete="current-password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div>
              <label htmlFor="settings-f4" className="block text-sm font-medium mb-1">Nova senha</label>
              <input id="settings-f4"
                type="password" autoComplete="new-password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit" disabled={passwordSaving}
                className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
              >
                {passwordSaving ? 'Salvando...' : 'Trocar Senha'}
              </button>
            </div>
          </form>
        </div>

        {/* Preferências */}
        <div className="rounded-[1.75rem] bg-foreground/[0.03] p-6">
          <div className="flex items-center gap-2 mb-4">
            <Palette className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Preferências</h2>
          </div>
          <form onSubmit={handleSavePreferences} className="space-y-4">
            <div>
              <label htmlFor="settings-f5" className="block text-sm font-medium mb-1">Tema</label>
              <select id="settings-f5"
                value={theme} onChange={(e) => setTheme(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              >
                <option value="system">Automático (segue o sistema)</option>
                <option value="light">Claro</option>
                <option value="dark">Escuro</option>
              </select>
            </div>
            <div>
              <label htmlFor="settings-f6" className="block text-sm font-medium mb-1">Moeda</label>
              <select id="settings-f6"
                value={currency} onChange={(e) => setCurrency(e.target.value)}
                className="w-full h-11 px-3 border border-input rounded-md bg-card focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
              >
                <option value="BRL">Real (R$)</option>
                <option value="USD">Dólar (US$)</option>
                <option value="EUR">Euro (€)</option>
              </select>
            </div>
            <div className="flex justify-end">
              <button
                type="submit" disabled={prefsSaving}
                className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-5 py-2 rounded-md text-sm font-medium transition disabled:opacity-50"
              >
                {prefsSaving ? 'Salvando...' : 'Salvar Preferências'}
              </button>
            </div>
          </form>
        </div>

        {/* Categorias */}
        <div className="rounded-[1.75rem] bg-foreground/[0.03] p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Tag className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-semibold">Categorias</h2>
            </div>
            <button
              onClick={handleOpenCreateCategory}
              className="bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen text-primary-foreground px-4 py-2 rounded-md text-sm font-medium transition"
            >
              + Nova Categoria
            </button>
          </div>

          {categoriesLoading ? (
            <SkeletonRows rows={3} label="Carregando categorias" />
          ) : categories.length === 0 ? (
            <p className="text-sm text-foreground">Nenhuma categoria cadastrada ainda.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {categories.map((cat) => (
                <li key={cat.id} className="flex items-center justify-between py-2.5 group">
                  <div className="flex items-center gap-3">
                    <span className="h-3.5 w-3.5 rounded-full shrink-0" style={{ backgroundColor: cat.color }} />
                    <span className="text-sm font-medium">{cat.name}</span>
                  </div>
                  <div className="flex gap-3 [@media(hover:hover)]:opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => handleOpenEditCategory(cat)} className="text-sm font-medium text-primary hover:text-primary">
                      Editar
                    </button>
                    <button onClick={() => handleDeleteCategory(cat)} className="text-sm font-medium text-danger hover:text-danger">
                      Excluir
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Aplicativos conectados */}
        <div className="rounded-[1.75rem] bg-foreground/[0.03] p-6">
          <div className="flex items-center gap-2 mb-1">
            <Plug className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Aplicativos conectados</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Aplicativos (como o Claude) que você autorizou a consultar e lançar na sua conta. Trocar a senha também encerra todos estes acessos.
          </p>

          {appsLoading ? (
            <SkeletonRows rows={2} label="Carregando aplicativos conectados" />
          ) : connectedApps.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum aplicativo conectado.</p>
          ) : (
            <ul className="divide-y divide-border/70">
              {connectedApps.map((app) => (
                <li key={app.clientId} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{app.clientName || 'Aplicativo sem nome'}</p>
                    <p className="text-xs text-muted-foreground">
                      Conectado em {formatDate(app.connectedAt)}
                      {app.lastRenewedAt !== app.connectedAt && ` · renovado em ${formatDate(app.lastRenewedAt)}`}
                    </p>
                  </div>
                  <button
                    onClick={() => handleRevokeApp(app)}
                    className="shrink-0 rounded-md border border-danger/30 px-3 py-1.5 text-sm font-medium text-danger transition hover:bg-danger/10"
                  >
                    Revogar acesso
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Zona de Perigo */}
        <div className="bg-danger/10 rounded-xl border border-danger/30 p-6">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="w-5 h-5 text-danger" />
            <h2 className="text-lg font-semibold text-danger">Zona de Perigo</h2>
          </div>
          <p className="text-sm text-danger/80 mb-4">
            Excluir sua conta é uma ação irreversível. Todos os seus dados (contas, transações, cartões, categorias) serão apagados.
          </p>

          {!showDeleteConfirm ? (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="bg-card dark:bg-transparent border border-danger/30 text-danger hover:bg-danger/10 px-5 py-2 rounded-lg text-sm font-medium transition"
            >
              Excluir minha conta
            </button>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="text-sm font-semibold text-danger">
                Tem certeza? Essa ação não pode ser desfeita.
              </p>
              <div>
                <label htmlFor="delete-password" className="block text-sm font-medium mb-1 text-danger">Digite sua senha para confirmar</label>
                <input
                  id="delete-password"
                  type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)}
                  className="w-full max-w-sm h-11 px-3 border border-danger/40 rounded-md bg-card focus:outline-none focus:border-danger focus:ring-2 focus:ring-danger/30"
                />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => { setShowDeleteConfirm(false); setDeletePassword(''); }}
                  className="px-4 py-2 text-sm text-foreground hover:underline"
                >
                  Cancelar
                </button>
                <button
                  onClick={handleDeleteAccount}
                  disabled={deleting || !deletePassword}
                  className="bg-danger hover:brightness-110 text-white px-5 py-2 rounded-lg text-sm font-medium transition disabled:opacity-50"
                >
                  {deleting ? 'Excluindo...' : 'Sim, excluir permanentemente'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {isCategoryModalOpen && (
        <Modal onClose={() => setIsCategoryModalOpen(false)} className="max-w-sm p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="font-display text-xl font-bold tracking-tight">
                {editingCategoryId ? 'Editar Categoria' : 'Nova Categoria'}
              </h2>
              <ModalCloseButton />
            </div>

            <form onSubmit={handleSubmitCategory} className="space-y-4">
              <div>
                <label htmlFor="settings-f7" className="block text-sm font-medium mb-1">Nome</label>
                <input id="settings-f7"
                  type="text" required minLength={2} placeholder="Ex: Educação, Pets, Viagem..."
                  value={categoryName} onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full h-11 px-3 border border-input rounded-md bg-transparent focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/30"
                />
              </div>
              <div>
                <label htmlFor="settings-f8" className="block text-sm font-medium mb-1">Cor</label>
                <input id="settings-f8"
                  type="color"
                  value={categoryColor} onChange={(e) => setCategoryColor(e.target.value)}
                  className="w-full h-10 p-1 border border-input rounded-lg bg-transparent cursor-pointer"
                />
              </div>

              <div className="flex justify-end gap-3 pt-3">
                <button type="button" data-modal-close className="px-4 py-2 text-sm text-foreground hover:underline">Cancelar</button>
                <button type="submit" disabled={categorySaving} className="px-5 py-2 rounded-md text-sm font-semibold text-primary-foreground shadow bg-primary hover:brightness-110 hover:-translate-y-px active:scale-[0.97] btn-sheen">
                  {categorySaving ? 'Salvando...' : 'Confirmar'}
                </button>
              </div>
            </form>
        </Modal>
      )}
    </div>
  );
}