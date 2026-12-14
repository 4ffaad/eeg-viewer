import type { SignalPreview } from "./types";

const MAX_PAGES = 8;
const MAX_BYTES = 16 * 1024 * 1024;

/** Viewer-local LRU; count numeric values conservatively, not JSON wire bytes. */
export class SignalPageCache {
  private pages = new Map<string, { preview: SignalPreview; bytes: number }>();
  private bytes = 0;

  get(key: string): SignalPreview | undefined {
    const entry = this.pages.get(key);
    if (!entry) return undefined;
    this.pages.delete(key);
    this.pages.set(key, entry);
    return entry.preview;
  }

  set(key: string, preview: SignalPreview): void {
    const previous = this.pages.get(key);
    if (previous) {
      this.bytes -= previous.bytes;
      this.pages.delete(key);
    }
    const values =
      preview.timeSeconds.length +
      preview.channels.reduce(
        (count, channel) =>
          count + channel.samples.length + (channel.timeSeconds?.length ?? 0),
        0,
      );
    const bytes =
      values * 16 +
      preview.channels.reduce(
        (count, channel) => count + channel.label.length * 2 + 128,
        0,
      ) +
      1024;
    if (bytes > MAX_BYTES) return;
    this.pages.set(key, { preview, bytes });
    this.bytes += bytes;
    while (this.pages.size > MAX_PAGES || this.bytes > MAX_BYTES) {
      const oldest = this.pages.entries().next().value;
      if (!oldest) break;
      this.bytes -= oldest[1].bytes;
      this.pages.delete(oldest[0]);
    }
  }

  clear(): void {
    this.pages.clear();
    this.bytes = 0;
  }
}
