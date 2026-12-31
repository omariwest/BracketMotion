// V1-04: saves the open case. One write at a time, always followed by the latest
// value, so an old write can never land after a newer one. "Saved" means that
// the last confirmed write is exactly what the clinician sees.
export type SaveStatus = "saved" | "pending" | "saving" | "failed";

type OpenCase<T> = {
  owner: string;
  id: string;
  value: T;
  wanted: string;
  // Null after a failed write: the server may still have stored it.
  confirmed: string | null;
  failed: boolean;
  writing: Promise<void> | null;
  timer: ReturnType<typeof setTimeout> | undefined;
};

export function createCaseSaver<T>({ write, onSaved, delay = 850 }: {
  write: (owner: string, id: string, value: T) => Promise<void>;
  onSaved?: (owner: string, id: string, value: T) => void;
  delay?: number;
}) {
  let open: OpenCase<T> | null = null;
  let online = true;
  const listeners = new Set<() => void>();
  // Writes that have started, by case. A closed case can still have one.
  const landing = new Map<string, Promise<void>>();

  const changed = () => listeners.forEach((listener) => listener());
  const unsaved = (item: OpenCase<T>) => item.wanted !== item.confirmed;

  const schedule = (item: OpenCase<T>) => {
    clearTimeout(item.timer);
    if (item !== open || !online || item.writing || !unsaved(item)) return;
    item.failed = false;
    item.timer = setTimeout(() => void send(item), delay);
  };

  const send = (item: OpenCase<T>): Promise<void> => {
    clearTimeout(item.timer);
    if (item.writing) return item.writing;
    const { owner, id, value, wanted } = item;
    item.failed = false;
    const writing = write(owner, id, value).then(
      () => {
        item.confirmed = wanted;
        onSaved?.(owner, id, value);
      },
      () => {
        item.confirmed = null;
        item.failed = item.wanted === wanted;
      },
    ).then(() => {
      item.writing = null;
      landing.delete(id);
      if (!item.failed) schedule(item);
      changed();
    });
    item.writing = writing;
    landing.set(id, writing);
    changed();
    return writing;
  };

  const close = () => {
    clearTimeout(open?.timer);
    open = null;
    changed();
  };

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    status(): SaveStatus {
      if (!open) return "saved";
      if (open.writing) return "saving";
      if (!unsaved(open)) return "saved";
      return open.failed ? "failed" : "pending";
    },
    // A case as it was loaded. Edits are accepted for this case and owner only.
    adopt(owner: string, id: string, value: T) {
      close();
      const wanted = JSON.stringify(value);
      open = {
        owner, id, value, wanted, confirmed: wanted,
        failed: false, writing: null, timer: undefined,
      };
      changed();
    },
    edit(owner: string, id: string, value: T) {
      if (!open || open.owner !== owner || open.id !== id) return;
      const wanted = JSON.stringify(value);
      if (wanted === open.wanted) return;
      open.value = value;
      open.wanted = wanted;
      open.failed = false;
      schedule(open);
      changed();
    },
    setOnline(next: boolean) {
      if (next === online) return;
      online = next;
      if (open) schedule(open);
      changed();
    },
    // Writes the latest value now. True when everything is stored.
    async flush(): Promise<boolean> {
      const item = open;
      if (!item) return true;
      if (item.writing) {
        await item.writing;
        if (item.failed) return false;
      }
      while (item === open && online && unsaved(item)) {
        await send(item);
        if (item.failed) return false;
      }
      return !unsaved(item);
    },
    // Resolves once no write of this case is on its way any more.
    async settled(id: string) {
      await landing.get(id);
    },
    // Nothing more is written for the case that was open.
    close,
  };
}
