import React, { useCallback, useEffect, useState } from 'react';
import type { AppConfig, AtomCard, VaultStats } from '@shared/types';
import { api } from '@/lib/api';
import { VaultGalleryView } from '@/views/VaultGalleryView';
import { AtomWallView } from '@/views/AtomWallView';
import { GraphView } from '@/views/GraphView';
import { ReportDetailView } from '@/views/ReportDetailView';
import { TopicLabView } from '@/views/TopicLabView';
import { TransformStudioView } from '@/views/TransformStudioView';
import { SettingsView } from '@/views/SettingsView';
import { IngestModal } from '@/components/IngestModal';
import { RemixBasketDrawer } from '@/components/RemixBasketDrawer';
import {
  BookOpen,
  Compass,
  FilePlus2,
  FolderInput,
  Layers,
  Moon,
  Network,
  Settings,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';

type NavView =
  | 'vault'
  | 'atoms'
  | 'graph'
  | 'topic'
  | 'studio'
  | 'settings'
  | 'detail';

export default function App() {
  const [view, setView] = useState<NavView>('vault');
  const [activeReportId, setActiveReportId] = useState<string | null>(null);
  const [studioReportId, setStudioReportId] = useState<string | null>(null);
  const [studioMode, setStudioMode] = useState<'report' | 'basket'>('report');

  const [config, setConfig] = useState<AppConfig | null>(null);
  const [stats, setStats] = useState<VaultStats | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const [ingestOpen, setIngestOpen] = useState(false);
  const [ingestTab, setIngestTab] = useState<'upload' | 'inbox' | 'paste'>('upload');

  const [basket, setBasket] = useState<AtomCard[]>([]);
  const [basketOpen, setBasketOpen] = useState(false);

  const [dark, setDark] = useState<boolean>(() => {
    return localStorage.getItem('rf_theme') === 'dark';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    localStorage.setItem('rf_theme', dark ? 'dark' : 'light');
  }, [dark]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, activeReportId]);

  const refreshGlobal = useCallback(async () => {
    try {
      const [cfg, st] = await Promise.all([api.getConfig(), api.getStats()]);
      setConfig(cfg);
      setStats(st);
    } catch {
      // ignore on boot retry
    }
  }, []);

  useEffect(() => {
    refreshGlobal();
    // Refresh inbox count whenever user returns to the browser tab
    const onFocus = () => refreshGlobal();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [refreshGlobal]);

  const bumpRefresh = () => {
    setRefreshKey((k) => k + 1);
    refreshGlobal();
  };

  const handleToggleBasket = (atom: AtomCard) => {
    setBasket((prev) =>
      prev.some((a) => a.id === atom.id)
        ? prev.filter((a) => a.id !== atom.id)
        : [...prev, atom]
    );
  };

  const openReport = (id: string) => {
    setActiveReportId(id);
    setView('detail');
  };

  const launchTransformForReport = (reportId: string) => {
    setStudioReportId(reportId);
    setStudioMode('report');
    setView('studio');
  };

  const launchTransformForBasket = () => {
    setStudioReportId(null);
    setStudioMode('basket');
    setView('studio');
  };

  const navItems: Array<{
    key: NavView;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    {
      key: 'vault',
      label: '研究报告库',
      icon: <BookOpen className="w-4 h-4" />,
      badge: stats?.totalReports,
    },
    {
      key: 'atoms',
      label: '原子素材墙',
      icon: <Layers className="w-4 h-4" />,
      badge: stats?.totalAtoms,
    },
    {
      key: 'graph',
      label: '知识关联图谱',
      icon: <Network className="w-4 h-4" />,
    },
    {
      key: 'topic',
      label: '话题锐化台',
      icon: <Compass className="w-4 h-4" />,
    },
    {
      key: 'studio',
      label: '插件锻造台',
      icon: <Wand2 className="w-4 h-4" />,
      badge: stats?.pluginCount,
    },
    {
      key: 'settings',
      label: '配置与插件',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Left Editorial Sidebar */}
      <aside
        className="w-full md:w-60 shrink-0 border-b md:border-b-0 md:border-r flex flex-col justify-between md:sticky md:top-0 md:h-screen"
        style={{
          background: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="p-4 space-y-5">
          {/* Brand */}
          <div className="flex items-center justify-between px-1.5 pt-1">
            <button
              onClick={() => setView('vault')}
              className="flex items-center gap-2.5 text-left cursor-pointer"
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-editorial font-bold text-lg shadow-sm"
                style={{ background: 'var(--accent)' }}
              >
                研
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="font-editorial text-base font-bold leading-tight tracking-tight">
                    ResearchForge
                  </span>
                  <span
                    className="text-[10px] font-mono-code px-1.5 py-0.5 rounded-md font-medium"
                    style={{ background: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                  >
                    v1.0
                  </span>
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  研铸 · 本地素材工厂
                </div>
              </div>
            </button>

            <button
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
              style={{ color: 'var(--text-secondary)', background: 'var(--bg-subtle)' }}
              title={dark ? '切换到浅色纸感主题' : '切换到深夜墨金主题'}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {/* Primary Ingest CTA */}
          <button
            onClick={() => {
              setIngestTab('upload');
              setIngestOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-medium text-white cursor-pointer hover:opacity-95 shadow-sm"
            style={{ background: 'var(--accent)' }}
          >
            <FilePlus2 className="w-4 h-4" />
            导入 Gemini 研报
          </button>

          {/* Navigation */}
          <nav className="space-y-1">
            {navItems.map((item) => {
              const active =
                view === item.key || (view === 'detail' && item.key === 'vault');
              return (
                <button
                  key={item.key}
                  onClick={() => setView(item.key)}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition cursor-pointer"
                  style={{
                    background: active ? 'var(--accent-soft)' : 'transparent',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    {item.icon}
                    {item.label}
                  </span>
                  {typeof item.badge === 'number' && (
                    <span
                      className="text-[11px] font-mono-code px-1.5 py-0.5 rounded-md"
                      style={{
                        background: active ? 'var(--bg-surface)' : 'var(--bg-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Vault Status Pill */}
        <div
          className="p-4 border-t text-xs space-y-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--text-muted)' }}>待挖掘富矿</span>
            <span className="font-mono-code font-semibold" style={{ color: 'var(--amber)' }}>
              {stats?.unminedReports ?? 0} 篇
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--text-muted)' }}>已衍生作品</span>
            <span className="font-mono-code font-semibold" style={{ color: 'var(--pine)' }}>
              {stats?.totalOutputs ?? 0} 篇
            </span>
          </div>
          <button
            onClick={() => setView('settings')}
            className="w-full mt-1 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer"
            style={{
              background: stats?.llmConfigured ? 'var(--pine-soft)' : 'var(--amber-soft)',
              color: stats?.llmConfigured ? 'var(--pine)' : 'var(--amber)',
            }}
          >
            <span>{stats?.llmConfigured ? '● 大模型 API 已就绪' : '○ 点击填写 API Key'}</span>
            <Sparkles className="w-3 h-3" />
          </button>
        </div>
      </aside>

      {/* Main Content Stage */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Top Inbox Alert Bar */}
        {stats && stats.inboxCount > 0 && (
          <div
            className="px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 text-xs"
            style={{
              background: 'var(--pine-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--pine)',
            }}
          >
            <div className="flex items-center gap-2 font-medium">
              <FolderInput className="w-4 h-4 shrink-0" />
              检测到本地收件箱 <span className="font-mono-code">vault/inbox/</span> 有{' '}
              <strong>{stats.inboxCount}</strong> 份新导出的研报文档待入库解剖！
            </div>
            <button
              onClick={() => {
                setIngestTab('inbox');
                setIngestOpen(true);
              }}
              className="px-3 py-1 rounded-lg text-white font-medium cursor-pointer"
              style={{ background: 'var(--pine)' }}
            >
              一键处理收件箱 →
            </button>
          </div>
        )}

        <div className="flex-1 p-5 md:p-8 max-w-[1440px] w-full mx-auto">
          {view === 'vault' && (
            <VaultGalleryView
              domains={config?.domains || []}
              refreshKey={refreshKey}
              onOpenReport={openReport}
              onTransformReport={launchTransformForReport}
              onOpenIngest={() => {
                setIngestTab('upload');
                setIngestOpen(true);
              }}
            />
          )}

          {view === 'atoms' && (
            <AtomWallView
              domains={config?.domains || []}
              basket={basket}
              refreshKey={refreshKey}
              onToggleBasket={handleToggleBasket}
              onOpenReport={openReport}
            />
          )}

          {view === 'graph' && (
            <GraphView refreshKey={refreshKey} onOpenReport={openReport} />
          )}

          {view === 'detail' && activeReportId && (
            <ReportDetailView
              reportId={activeReportId}
              domains={config?.domains || []}
              basket={basket}
              dark={dark}
              onBack={() => setView('vault')}
              onOpenReport={openReport}
              onToggleBasket={handleToggleBasket}
              onTransformReport={launchTransformForReport}
              onChanged={bumpRefresh}
            />
          )}

          {view === 'topic' && (
            <TopicLabView
              llmConfigured={Boolean(stats?.llmConfigured)}
              geminiConfigured={Boolean(stats?.geminiConfigured)}
              onOpenReport={openReport}
              onOpenIngest={() => {
                setIngestTab('upload');
                setIngestOpen(true);
              }}
              onChanged={bumpRefresh}
            />
          )}

          {view === 'studio' && (
            <TransformStudioView
              initialReportId={studioReportId}
              initialMode={studioMode}
              basket={basket}
              dark={dark}
              llmConfigured={Boolean(stats?.llmConfigured)}
              refreshKey={refreshKey}
              onGoSettings={() => setView('settings')}
              onSavedOutput={bumpRefresh}
              onOpenBasket={() => setBasketOpen(true)}
            />
          )}

          {view === 'settings' && config && (
            <SettingsView
              config={config}
              onConfigSaved={(next) => {
                setConfig(next);
                bumpRefresh();
              }}
              onPluginsChanged={bumpRefresh}
            />
          )}
        </div>
      </main>

      {/* Floating Remix Basket Pill */}
      {basket.length > 0 && (
        <button
          onClick={() => setBasketOpen(true)}
          className="fixed bottom-6 right-6 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full text-sm font-semibold text-white cursor-pointer hover:scale-[1.02] transition"
          style={{
            background: 'var(--accent)',
            boxShadow: 'var(--shadow-float)',
          }}
        >
          <Layers className="w-4 h-4" />
          跨报告创作篮 ({basket.length})
        </button>
      )}

      {/* Drawers & Modals */}
      <RemixBasketDrawer
        open={basketOpen}
        items={basket}
        onClose={() => setBasketOpen(false)}
        onRemove={(id) => setBasket((prev) => prev.filter((a) => a.id !== id))}
        onClear={() => setBasket([])}
        onLaunchTransform={launchTransformForBasket}
      />

      <IngestModal
        open={ingestOpen}
        initialTab={ingestTab}
        onClose={() => setIngestOpen(false)}
        onIngested={() => bumpRefresh()}
        onOpenReport={openReport}
      />
    </div>
  );
}
