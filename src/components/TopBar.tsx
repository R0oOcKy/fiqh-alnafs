"use client";

import type { MapSummary } from "@/content/types";
import { ar } from "@/i18n/ar";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";
import { Search } from "./Search";
import { MoreMenu, TagChooser, ViewMenu, usePopover } from "./Menus";
import { PublishButton } from "./editor/PublishButton";

export function TopBar({
  c,
  maps,
  sidebarOpen,
  onToggleSidebar,
  onPick,
}: {
  c: MapController;
  maps: MapSummary[];
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onPick: (id: string) => void;
}) {
  const { map } = c;
  const { open: menuOpen, setOpen: setMenuOpen, ref: menuRef } = usePopover();
  const preview = c.editorBuild && c.mode === "view";

  return (
    <header className="topbar">
      <button type="button" className="iconbtn" aria-label={ar.toggleSidebar} aria-pressed={sidebarOpen} onClick={onToggleSidebar}>
        <Icon.Sidebar />
      </button>
      <div className="topbar__title">{ar.appTitle}</div>
      <div className="topbar__divider" />
      <div className="switcher" ref={menuRef}>
        <button type="button" className="switcher__btn" aria-haspopup="menu" aria-expanded={menuOpen} aria-label={ar.mapSwitcher} onClick={() => setMenuOpen((o) => !o)}>
          {map.title}
          <span className="iconbtn" style={{ width: 16, height: 16 }} aria-hidden="true">
            <Icon.Chevron />
          </span>
        </button>
        {menuOpen && (
          <div className="menu" role="menu">
            {maps.map((m) => (
              <a key={m.id} role="menuitem" className={`menu__item${m.id === map.id ? " menu__item--active" : ""}`} href={`/maps/${m.id}/`}>
                {m.title}
                <small>{ar.pagesCount(m.pageCount)}</small>
              </a>
            ))}
            {c.editor && (
              <>
                <div className="ctx__sep" />
                <button type="button" role="menuitem" className="menu__item" onClick={() => { setMenuOpen(false); c.openDialog({ kind: "newMap" }); }}>
                  {ar.newMap}
                </button>
                <button type="button" role="menuitem" className="menu__item" onClick={() => { setMenuOpen(false); c.openDialog({ kind: "renameMap" }); }}>
                  {ar.renameMap}
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {c.editorBuild && (
        <div className="modeswitch" role="group" aria-label={ar.modeSwitch}>
          <button type="button" className={`modeswitch__btn${c.mode === "edit" ? " modeswitch__btn--on" : ""}`} aria-pressed={c.mode === "edit"} onClick={() => c.setMode("edit")}>
            {ar.editMode}
          </button>
          <span aria-hidden="true">|</span>
          <button type="button" className={`modeswitch__btn${c.mode === "view" ? " modeswitch__btn--on" : ""}`} aria-pressed={c.mode === "view"} onClick={() => c.setMode("view")}>
            {ar.viewMode}
          </button>
        </div>
      )}
      <Search map={map} onPick={onPick} />
      {/* a computer: three labelled buttons; a phone: the same in one «⋯» menu (CSS picks) */}
      <div className="topbar__tools">
        <TagChooser c={c} />
        <ViewMenu c={c} />
        <button type="button" className={`pill pill--small ${c.glossaryOpen ? "pill--gold" : "pill--muted"}`} aria-pressed={c.glossaryOpen} title={ar.glossary.barTitle} onClick={c.toggleGlossary}>
          <Icon.Book />
          {ar.glossary.open}
        </button>
        <button type="button" className="pill pill--small pill--muted" title={ar.feedback.buttonTitle} aria-label={ar.feedback.buttonTitle} onClick={() => c.openFeedback(null)}>
          <Icon.Message />
          {ar.feedback.button}
        </button>
      </div>
      <MoreMenu c={c} />
      {c.editor && (
        <>
          <AddMenu c={c} />
          <PublishButton c={c} />
        </>
      )}
      {preview && (
        <button type="button" className="pill pill--small pill--preview" onClick={() => c.setMode("edit")}>
          {ar.previewBanner} · {ar.backToEdit}
        </button>
      )}
    </header>
  );
}

/** «+»: what the Editor adds (SPEC §5.1 v1.2) — a new topic, or PDFs in bulk. */
function AddMenu({ c }: { c: MapController }) {
  const { open, setOpen, ref } = usePopover();
  const pick = (f: () => void) => () => {
    setOpen(false);
    f();
  };
  return (
    <div className="popover popover--end" ref={ref}>
      <button type="button" className="pill pill--small pill--muted addmenu__btn" aria-haspopup="menu" aria-expanded={open} aria-label={ar.addMenu} title={ar.addMenu} onClick={() => setOpen((o) => !o)}>
        <Icon.Plus />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button type="button" role="menuitem" className="menu__item" onClick={pick(() => c.openDialog({ kind: "newPage", parent: c.map.rootId }))}>
            {ar.newTopic}
          </button>
          <button type="button" role="menuitem" className="menu__item" onClick={pick(() => c.openDialog({ kind: "import" }))}>
            {ar.importPdfs}
          </button>
        </div>
      )}
    </div>
  );
}
