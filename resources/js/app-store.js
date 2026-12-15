/* Notease's tiny, dependency-free persistence layer. In desktop mode, a JSON file
   in Neutralino's OS application-data directory is the source of truth. A
   localStorage fallback keeps the UI usable in a normal browser for development. */
(function () {
  "use strict";

  const DB_KEY = "notease.database.v1";
  const APP_VERSION = "1.0.0";
  const defaultSettings = {
    notesDir: "",
    runOnStart: false,
    trashRetentionDays: 7,
    spellcheck: true,
    sort: "updated",
  };

  const isNeutralino = Boolean(window.Neutralino && typeof window.NL_PORT !== "undefined");
  let db = { schemaVersion: 1, notes: [], settings: { ...defaultSettings } };
  let ready;

  function id() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }

  function dataFilePath() {
    const root = String(window.NL_DATAPATH || "").replace(/[\\/]+$/, "");
    if (!root) throw new Error("Neutralino did not provide an application data directory");
    const separator = window.NL_OS === "Windows" ? "\\" : "/";
    return `${root}${separator}notes.json`;
  }

  async function loadDatabase() {
    if (isNeutralino) {
      await window.Neutralino.init();
      window.Neutralino.events.on("windowClose", () => window.Neutralino.app.exit());
      const filesystem = window.Neutralino.filesystem;
      const filePath = dataFilePath();
      let raw = "";
      let foundDatabase = true;
      try {
        raw = await filesystem.readFile(filePath);
      } catch (error) {
        if (!error || (error.code !== "NE_FS_FILRDER" && error.code !== "ENOENT")) throw error;
        foundDatabase = false;
        // Neutralino creates NL_DATAPATH for its own log/window-state files; do not
        // call createDirectory here because it errors when that directory already exists.
        // Migrate data created by earlier builds that used Neutralino's key-value store.
        try { raw = await window.Neutralino.storage.getData(DB_KEY); }
        catch (migrationError) { console.warn("Legacy Notease storage was unavailable", migrationError); }
      }
      if (raw) db = JSON.parse(raw);
      if (!foundDatabase) {
        await persist();
        if (raw) {
          try { await window.Neutralino.storage.removeData(DB_KEY); }
          catch (migrationError) { console.warn("Migrated notes, but could not remove the old storage record", migrationError); }
        }
      }
      await expireTrash();
      return;
    }
    try {
      const raw = window.localStorage.getItem(DB_KEY);
      if (raw) db = JSON.parse(raw);
      await expireTrash();
    } catch (_) { /* storage may be disabled in a private browser context */ }
  }

  async function expireTrash() {
    const days = Number(db.settings && db.settings.trashRetentionDays);
    if (!(days > 0)) return;
    const cutoff = Date.now() - days * 86400000;
    const previousCount = db.notes.length;
    db.notes = db.notes.filter((note) => {
      if (!note.deleted || !note.deletedAt) return true;
      return new Date(note.deletedAt).getTime() > cutoff;
    });
    if (db.notes.length !== previousCount) await persist();
  }

  async function persist() {
    const raw = JSON.stringify(db);
    if (isNeutralino) {
      await window.Neutralino.filesystem.writeFile(dataFilePath(), raw);
      return;
    }
    try { window.localStorage.setItem(DB_KEY, raw); }
    catch (error) { throw new Error("Could not save notes in this browser profile.", { cause: error }); }
  }

  function titleOf(content) {
    const line = String(content || "").split(/\r?\n/).map((part) => part.trim()).find(Boolean) || "";
    return line.replace(/^#{1,6}\s+/, "").replace(/^[-*+]\s+/, "").slice(0, 120) || "Untitled";
  }

  function excerptOf(content) {
    return String(content || "").replace(/```[\s\S]*?```/g, " code ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " image ")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[#>*_`~|-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 180);
  }

  function withSummary(note) {
    return {
      ...note,
      title: titleOf(note.content),
      excerpt: excerptOf(note.content),
      tags: Array.isArray(note.tags) ? note.tags : [],
    };
  }

  function counts() {
    const active = db.notes.filter((note) => !note.deleted && !note.archived);
    return {
      active: active.length,
      archive: db.notes.filter((note) => !note.deleted && note.archived).length,
      trash: db.notes.filter((note) => note.deleted).length,
      pinned: active.filter((note) => note.pinned).length,
      total: db.notes.length,
    };
  }

  function compareNotes(a, b) {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (db.settings.sort === "title") return a.title.localeCompare(b.title);
    if (db.settings.sort === "created") return (b.createdAt || "").localeCompare(a.createdAt || "");
    return (b.updatedAt || "").localeCompare(a.updatedAt || "");
  }

  const api = {
    ready: () => ready,
    async list(view) {
      await ready;
      await expireTrash();
      let notes = db.notes.filter((note) => {
        if (view === "archive") return !note.deleted && note.archived;
        if (view === "trash") return note.deleted;
        return !note.deleted && !note.archived;
      }).map(withSummary).sort(compareNotes);
      return { notes, counts: counts() };
    },
    async get(noteId) {
      await ready;
      const note = db.notes.find((item) => item.id === noteId);
      if (!note) throw new Error("Note not found");
      return withSummary(note);
    },
    async create() {
      await ready;
      const now = new Date().toISOString();
      const note = { id: id(), content: "", tags: [], pinned: false, archived: false, deleted: false, createdAt: now, updatedAt: now };
      db.notes.unshift(note);
      await persist();
      return withSummary(note);
    },
    async save(noteId, content, tags) {
      await ready;
      const note = db.notes.find((item) => item.id === noteId);
      if (!note) throw new Error("Note not found");
      note.content = String(content || "");
      note.tags = Array.isArray(tags) ? [...new Set(tags.map(String))] : note.tags;
      note.updatedAt = new Date().toISOString();
      await persist();
      return withSummary(note);
    },
    async patch(noteId, changes) {
      await ready;
      const note = db.notes.find((item) => item.id === noteId);
      if (!note) throw new Error("Note not found");
      for (const key of ["archived", "deleted", "pinned"]) {
        if (typeof changes[key] === "boolean") note[key] = changes[key];
      }
      if (Object.prototype.hasOwnProperty.call(changes, "deleted")) {
        note.deletedAt = changes.deleted ? new Date().toISOString() : null;
      }
      note.updatedAt = new Date().toISOString();
      await persist();
      return withSummary(note);
    },
    async remove(noteId) {
      await ready;
      db.notes = db.notes.filter((item) => item.id !== noteId);
      await persist();
      return { success: true };
    },
    async settings() {
      await ready;
      const dataPath = isNeutralino ? dataFilePath() : "This browser profile";
      return {
        settings: { ...defaultSettings, ...db.settings, notesDir: dataPath },
        defaults: { ...defaultSettings, notesDir: dataPath },
        appVersion: isNeutralino ? `${APP_VERSION} · Neutralinojs ${window.NL_VERSION || ""}` : `${APP_VERSION} · Browser`,
      };
    },
    async saveSettings(data) {
      await ready;
      db.settings = { ...db.settings, ...data };
      await persist();
      return this.settings();
    },
    async exportMarkdown() {
      await ready;
      const notes = db.notes.filter((note) => !note.deleted).map(withSummary);
      if (!notes.length) throw new Error("There are no notes to export yet.");
      const frontmatter = (note) => [
        "---",
        `id: ${JSON.stringify(note.id)}`,
        `created: ${JSON.stringify(note.createdAt || "")}`,
        `updated: ${JSON.stringify(note.updatedAt || "")}`,
        `archived: ${Boolean(note.archived)}`,
        `tags: ${JSON.stringify(note.tags || [])}`,
        "---",
        "",
      ].join("\n");

      if (isNeutralino) {
        const directory = await window.Neutralino.os.showFolderDialog("Choose an export folder");
        if (!directory) return 0;
        const separator = window.NL_OS === "Windows" ? "\\" : "/";
        const usedNames = new Set();
        for (const note of notes) {
          let slug = note.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 64) || "untitled";
          let filename = `${slug}.md`;
          let index = 2;
          while (usedNames.has(filename.toLowerCase())) filename = `${slug}-${index++}.md`;
          usedNames.add(filename.toLowerCase());
          await window.Neutralino.filesystem.writeFile(`${directory.replace(/[\\/]+$/, "")}${separator}${filename}`, `${frontmatter(note)}${note.content || ""}\n`);
        }
        return notes.length;
      }

      const content = notes.map((note) => `# ${note.title}\n\n${frontmatter(note)}${note.content || ""}`).join("\n\n---\n\n");
      const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `notease-export-${new Date().toISOString().slice(0, 10)}.md`;
      link.click();
      URL.revokeObjectURL(link.href);
      return notes.length;
    },
  };

  ready = loadDatabase().catch((error) => {
    console.error("Notease could not initialize local storage", error);
    throw error;
  });

  window.NoteaseStore = { api, isNeutralino };
})();
