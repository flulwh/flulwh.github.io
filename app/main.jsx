import { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SoundProvider, useSound } from 'echo-ui-core/sound';
import { HardwareButton } from './components/echo/hardware-button';
import { Segmented } from './components/echo/segmented';
import { Switch } from './components/echo/switch';
import { Panel } from './components/echo/panel';
import { Badge } from './components/echo/badge';
import { StatusDot } from './components/echo/status-dot';
import { EngravedPlate } from './components/echo/engraved-plate';
import { LcdChip } from './components/echo/lcd-chip';
import { useRepositories } from './useRepositories';
import './components/echo/echo-theme.css';
import './styles.css';

const EMAIL = 'weakboy100121@outlook.com';
const NAV = [['home', '首页'], ['folio', 'Folio'], ['index', '开源档案'], ['contact', '联系']];
const clockText = () => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date());
const dateText = (value) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(date); };
const syncText = { live: '已从 GitHub 同步', cache: '正在显示本地缓存', snapshot: '正在显示离线快照', loading: '正在连接 GitHub', error: '暂时无法读取项目，请稍后刷新' };

function Icon({ name = 'arrow', ...props }) {
  const paths = { arrow: <path d='M5 12h14m-5-5 5 5-5 5' />, external: <><path d='M7 17 17 7M7 7h10v10' /></>, down: <path d='M12 4v16m-6-6 6 6 6-6' />, search: <><circle cx='10.5' cy='10.5' r='6.5' /><path d='m16 16 4 4' /></>, refresh: <><path d='M20 7v5h-5M4 17v-5h5' /><path d='M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1' /></>, copy: <><rect x='8' y='8' width='12' height='13' rx='2' /><path d='M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3' /></>, check: <path d='m5 12 4 4L19 6' />, menu: <path d='M4 7h16M4 17h16' />, close: <path d='m6 6 12 12M6 18 18 6' />, mail: <><rect x='3' y='5' width='18' height='14' rx='3' /><path d='m3 7 9 6 9-6' /></>, star: <path d='m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9Z' />, branch: <><circle cx='6' cy='5' r='2' /><circle cx='6' cy='19' r='2' /><circle cx='18' cy='5' r='2' /><path d='M6 7v10M18 7a8 8 0 0 1-8 8H6' /></>, book: <><path d='M4 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-3H4z' /><path d='M20 4h-4a3 3 0 0 0-3 3m0 14a4 4 0 0 1 4-3h3V4' /></>, sound: <><path d='m11 4-5 4H3v8h3l5 4ZM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14' /></> };
  return <svg width='20' height='20' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='1.6' strokeLinecap='round' strokeLinejoin='round' aria-hidden='true' {...props}>{paths[name] || paths.arrow}</svg>;
}

function App() {
  const { muted, setMuted } = useSound();
  const { repos, syncedAt, source, loading, refresh } = useRepositories();
  const [clock, setClock] = useState(clockText);
  const [menuOpen, setMenuOpen] = useState(false);
  const [active, setActive] = useState('home');
  const [filter, setFilter] = useState(0);
  const [query, setQuery] = useState('');
  const [includeForks, setIncludeForks] = useState(true);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const menuButton = useRef(null); const menuRef = useRef(null); const copyTimer = useRef(null);
  const filtered = useMemo(() => repos.filter((repo) => (includeForks || !repo.fork) && (filter !== 1 || !repo.fork) && (filter !== 2 || repo.fork) && `${repo.name} ${repo.description} ${repo.language}`.toLowerCase().includes(query.trim().toLowerCase())), [repos, filter, query, includeForks]);
  const originalCount = repos.filter((repo) => !repo.fork).length;

  useEffect(() => { const timer = setInterval(() => { if (!document.hidden) setClock(clockText()); }, 20000); return () => { clearInterval(timer); clearTimeout(copyTimer.current); }; }, []);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => { for (const entry of entries) if (entry.isIntersecting) setActive(entry.target.id); }, { rootMargin: '-15% 0px -65% 0px' });
    NAV.forEach(([id]) => { const node = document.getElementById(id); if (node) observer.observe(node); });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const keydown = (event) => {
      if (event.target instanceof HTMLElement && (event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName))) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key.toLowerCase() === 'm') { event.preventDefault(); setMenuOpen((old) => !old); }
      if (menuOpen && event.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus(); }
      if (menuOpen && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
        event.preventDefault(); const links = [...menuRef.current.querySelectorAll('a')]; const current = links.indexOf(document.activeElement); links[(current + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length]?.focus();
      }
    };
    document.addEventListener('keydown', keydown); return () => document.removeEventListener('keydown', keydown);
  }, [menuOpen]);
  useEffect(() => { if (menuOpen) menuRef.current?.querySelector('a')?.focus(); }, [menuOpen]);
  const closeMenu = (id) => { setMenuOpen(false); setActive(id); requestAnimationFrame(() => { const target = document.getElementById(id); target?.focus({ preventScroll: true }); }); };
  const copyEmail = async () => {
    try { await navigator.clipboard.writeText(EMAIL); setCopied(true); setMessage('邮箱地址已复制。'); clearTimeout(copyTimer.current); copyTimer.current = setTimeout(() => setCopied(false), 3000); }
    catch { setMessage(`未能访问剪贴板，请选择并复制下方邮箱：${EMAIL}`); }
  };

  return <>
    <a className='skip-link' href='#main'>跳到主要内容</a>
    <header className='site-header page-width'>
      <a className='wordmark' href='#home' aria-label='flulwh 首页'><span className='monogram'>f.</span><span>flulwh<small>INDEPENDENT BUILDER</small></span></a>
      <nav className='desktop-nav' aria-label='主导航'>{NAV.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}>{label}</a>)}</nav>
      <div className='header-actions'><a className='github-link' href='https://github.com/flulwh' target='_blank' rel='noreferrer'>GitHub <Icon name='external' /></a><HardwareButton ref={menuButton} iconOnly icon={<Icon name={menuOpen ? 'close' : 'menu'} />} aria-label={menuOpen ? '关闭导航' : '打开导航'} aria-expanded={menuOpen} aria-controls='mobile-menu' onClick={() => setMenuOpen((old) => !old)} /></div>
      <nav id='mobile-menu' ref={menuRef} className='mobile-menu' aria-label='快捷导航' hidden={!menuOpen}>{NAV.map(([id, label], index) => <a key={id} href={`#${id}`} onClick={() => closeMenu(id)}><small>0{index + 1}</small>{label}<Icon name='external' /></a>)}<span>M 打开 · ↑ ↓ 选择 · Esc 关闭</span></nav>
    </header>
    <main id='main' className='page-width'>
      <section id='home' tabIndex={-1} className='hero-section' aria-labelledby='intro-title'>
        <div className='hero-topline'><span className='status-label'><StatusDot decorative /> 持续构建，认真打磨。</span><span className='location'>SHANGHAI, CN <span className='clock-value'>{clock}</span> <span className='utc'>UTC+8</span></span></div>
        <div className='intro-grid'>
          <div className='intro-copy'><p className='eyebrow'>PERSONAL SPACE / NO. 001</p><h1 id='intro-title'>Small tools.<br />Made with <em>care.</em></h1><p className='intro-description'>你好，我是 <strong>flulwh</strong>。<br />把日常里的小想法，做成好用、耐用的工具。<br className='desktop-break' />关注阅读体验、本地优先，以及恰到好处的细节。</p><div className='hero-actions'><HardwareButton variant='primary' href='#folio' trailingIcon={<Icon name='down' />}>看看我的作品</HardwareButton><HardwareButton variant='ghost' href='#contact' trailingIcon={<Icon name='external' />}>打个招呼</HardwareButton></div><div className='intro-footnote'><span>DESIGN MINDED.</span><span>OPEN SOURCE AT HEART.</span></div></div>
          <div className='desk'>
            <div className='desk-heading'><span>ON MY DESK</span><span>01 / NOW</span></div>
            <Panel className='current-project'><div className='project-top'><span className='folio-symbol'><Icon name='book' /></span><Badge variant='outline'>持续开发中</Badge></div><div className='desk-title'><h2>Folio</h2><p>A quieter place to read.</p></div><Panel variant='screen' className='reading-screen'><span className='reading-label'>THE READING ROOM</span><p>把世界调低一点，<br />把故事放近一点。</p><span className='reading-line' /><span className='reading-meta'>LOCAL FIRST · ALWAYS YOURS</span></Panel><div className='desk-project-footer'><span>WINDOWS + ANDROID</span><a href='#folio' aria-label='了解 Folio 阅读器'><Icon name='external' /></a></div></Panel>
            <div className='desk-bottom'><EngravedPlate>BUILT SLOWLY. BUILT TO STAY.</EngravedPlate><span className='desk-screw' aria-hidden='true'>+</span></div>
          </div>
        </div>
        <div className='hero-bottom'><span>独立开发 / 阅读与工具 / 开放分享</span><a href='#folio'>向下探索 <Icon name='down' /></a></div>
      </section>

      <section id='folio' tabIndex={-1} className='work-section section-block' aria-labelledby='work-title'>
        <div className='section-heading'><div><p className='eyebrow'>01 / SELECTED WORK</p><h2 id='work-title'>为长久的阅读而做。</h2></div><span className='section-note'>ONE PROJECT, MANY DETAILS.</span></div>
        <Panel className='featured-project'>
          <div className='featured-copy'><div className='featured-heading'><span className='folio-symbol'><Icon name='book' /></span><span>Folio<small>你的书，始终在你这里。</small></span></div><p>一套本地优先的双端阅读器。书架、阅读进度与笔记留在自己的设备，同一 Wi-Fi 下直接同步。</p><div className='project-tags'><Badge>Windows</Badge><Badge>Android</Badge><Badge variant='outline'>开源 · 无需账号</Badge></div><div className='featured-actions'><HardwareButton href='https://flulwh.github.io/folio/' trailingIcon={<Icon name='external' />}>探索 Folio</HardwareButton><a className='understated-link' href='https://github.com/flulwh/folio' target='_blank' rel='noreferrer'>查看源码 <Icon name='external' /></a></div></div>
          <a className='project-preview' href='https://flulwh.github.io/folio/' aria-label='查看 Folio 官网与下载'><div className='window-bar'><span className='window-mark'><i /><i /><i /></span><span>FOLIO / YOUR PERSONAL LIBRARY</span><Icon name='external' /></div><img src='/assets/folio-shelf.png' alt='Folio 桌面端书架界面，按封面展示本地书籍' width='1583' height='922' loading='lazy' decoding='async' /></a>
        </Panel>
        <div className='principles'><article><span>01</span><div><h3>安静，但有回应。</h3><p>减少打断，在需要的时候给出清楚的反馈。</p></div></article><article><span>02</span><div><h3>数据，属于自己。</h3><p>离线可用，可以带走，不必先把生活交给云端。</p></div></article><article><span>03</span><div><h3>小事，值得认真。</h3><p>从一个真实的需求出发，把细节慢慢做好。</p></div></article></div>
      </section>

      <section id='index' tabIndex={-1} className='archive-section section-block' aria-labelledby='archive-title'>
        <div className='section-heading'><div><p className='eyebrow'>02 / OPEN SOURCE ARCHIVE</p><h2 id='archive-title'>正在做的，做过的。</h2></div><LcdChip label='PUBLIC REPOS' value={String(repos.length).padStart(2, '0')} glow={false} /></div>
        <div className='archive-intro'><p>一份持续更新的项目目录，从阅读器到日常工具。</p><a className='understated-link' href='https://github.com/flulwh?tab=repositories' target='_blank' rel='noreferrer'>全部仓库 <Icon name='external' /></a></div>
        <div className='archive-toolbar'><Segmented aria-label='项目类型' options={['全部', '原创', 'Fork']} value={filter} onValueChange={(value) => { setFilter(value); if (value === 2) setIncludeForks(true); }} /><label className='search-box'><Icon name='search' /><span className='sr-only'>搜索项目或技术</span><input type='search' value={query} onChange={(event) => setQuery(event.target.value)} placeholder='搜索项目或技术…' /></label></div>
        <div className='repository-list' aria-busy={loading}><div className='list-heading' aria-hidden='true'><span>PROJECT / 项目</span><span>LANGUAGE</span><span>LAST UPDATED</span><span /></div>{filtered.map((repo, index) => <a className='repository-row' href={repo.url} target='_blank' rel='noreferrer' key={repo.name}><div className='repo-name'><span className='repo-number'>{String(index + 1).padStart(2, '0')}</span><div><h3>{repo.name}{repo.fork && <span className='fork-label'><Icon name='branch' /> Fork</span>}</h3><p>{repo.description || '在 GitHub 了解这个项目。'}</p></div></div><span className='repo-language'>{repo.language}</span><time dateTime={repo.pushedAt || undefined}>{dateText(repo.pushedAt)}</time><Icon name='external' /></a>)}{!filtered.length && <div className='empty-state'><Icon name='search' /><h3>{loading ? '正在读取项目…' : '这里暂时没有匹配的项目。'}</h3><p>{source === 'error' ? 'GitHub 和离线快照暂时不可用，可以再次刷新。' : '试试其他关键词，或切换项目类型。'}</p>{query && <HardwareButton onClick={() => setQuery('')}>清空搜索</HardwareButton>}</div>}</div>
        <div className='archive-footer'><p className='sync-status' role='status'><StatusDot on={source === 'live'} decorative />{loading ? '正在同步公开仓库…' : syncText[source]}{syncedAt && <span> · {dateText(syncedAt)}</span>}</p><HardwareButton loading={loading} onClick={refresh} icon={<Icon name='refresh' />}>刷新项目</HardwareButton></div>
      </section>

      <section className='about-section section-block' aria-labelledby='about-title'><div className='about-copy'><p className='eyebrow'>A NOTE FROM THE WORKBENCH</p><h2 id='about-title'>保持好奇。<br /><span>把日子里的小问题，<br />变成值得留下的东西。</span></h2><p>我喜欢清晰的界面，也喜欢打开就能用的工具。在这里记录一些正在发生的尝试，分享源码，慢慢迭代。</p><div className='about-signature'>flulwh<span>独立开发者 / 持续学习中</span></div></div><Panel className='preferences-panel'><div className='preferences-title'><Icon name='sound' /><span>让这里，顺手一点。</span></div><div className='preference-row'><div><span id='sound-label'>交互音效</span><p>按下按钮时，一点轻轻的回应。</p></div><Switch aria-labelledby='sound-label' checked={!muted} onCheckedChange={(enabled) => setMuted(!enabled)} /></div><div className='preference-row'><div><span id='fork-label'>显示 Fork 项目</span><p>也看看我关注和参与的开源项目。</p></div><Switch aria-labelledby='fork-label' checked={includeForks} onCheckedChange={(enabled) => { setIncludeForks(enabled); if (!enabled && filter === 2) setFilter(0); }} /></div><div className='preferences-meta'><LcdChip label='ORIGINAL' value={String(originalCount).padStart(2, '0')} glow={false} /><span>声音默认关闭<br />随时按你的习惯来。</span></div></Panel></section>

      <section id='contact' tabIndex={-1} className='contact-section section-block' aria-labelledby='contact-title'><div className='contact-topline'><p className='eyebrow'>03 / KEEP IN TOUCH</p><span className='status-label'><StatusDot decorative /> 欢迎交流</span></div><div className='contact-grid'><div><h2 id='contact-title'>好想法，<br />从一句 <em>Hello.</em> 开始。</h2><p>聊聊阅读、开源，或一件值得慢慢做的事。</p></div><div className='contact-details'><span className='contact-caption'>DROP ME A LINE</span><a className='email-address' href={`mailto:${EMAIL}`}>{EMAIL}</a><div className='contact-buttons'><HardwareButton href={`mailto:${EMAIL}`} icon={<Icon name='mail' />}>写封邮件</HardwareButton><HardwareButton onClick={copyEmail} icon={<Icon name={copied ? 'check' : 'copy'} />}>{copied ? '已复制' : '复制邮箱'}</HardwareButton></div><p className='copy-message' role='status'>{message}</p><div className='social-links'><a href='https://github.com/flulwh' target='_blank' rel='noreferrer'>GitHub <Icon name='external' /></a><a href='https://wpa.qq.com/msgrd?v=3&uin=3586212613&site=qq&menu=yes' target='_blank' rel='noreferrer'>QQ / 3586212613 <Icon name='external' /></a></div></div></div></section>
    </main>
    <footer className='site-footer page-width'><a className='footer-wordmark' href='#home'>flulwh<span>© {new Date().getFullYear()}</span></a><span>SMALL TOOLS. CONSIDERED DETAILS.</span><a href='https://echo-ui.com/' target='_blank' rel='noreferrer'>Crafted with Echo UI <Icon name='external' /></a></footer>
  </>;
}

createRoot(document.getElementById('root')).render(<SoundProvider defaultMuted haptics><App /></SoundProvider>);