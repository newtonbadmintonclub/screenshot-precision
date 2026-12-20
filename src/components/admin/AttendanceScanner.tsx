import { useEffect, useRef, useState } from "react";
import { ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";

type Player = { id: string; code: string; player_name: string };
type Decoder = {
  new (options: { formats: string[] }): {
    detect(frame: HTMLVideoElement): Promise<Array<{ rawValue: string }>>;
  };
  getSupportedFormats(): Promise<string[]>;
};

function Camera({ stop }: { stop: (message: string, code?: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const callback = useRef(stop);
  callback.current = stop;
  useEffect(() => {
    let closed = false;
    let stream: MediaStream | undefined;
    let timer: number | undefined;
    const element = video.current!;
    const release = () => {
      closed = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
      element.srcObject = null;
    };
    function finish(message: string, code?: string) {
      if (closed) return;
      release();
      callback.current(message, code);
    }
    const hide = () => {
      if (document.hidden) finish("Kamera dihentikan saat halaman disembunyikan.");
    };
    async function start() {
      try {
        const Detector = (window as Window & { BarcodeDetector?: Decoder }).BarcodeDetector;
        if (
          !Detector ||
          !navigator.mediaDevices?.getUserMedia ||
          !(await Detector.getSupportedFormats()).includes("qr_code")
        ) {
          finish("Pemindaian tidak didukung di browser ini. Masukkan kode tiket.");
          return;
        }
        if (closed) return;
        const reader = new Detector({ formats: ["qr_code"] });
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (closed) {
          release();
          return;
        }
        element.srcObject = stream;
        await element.play();
        async function scan() {
          if (closed) return;
          try {
            const codes = await reader.detect(element);
            if (codes.length === 1) {
              finish("", codes[0]!.rawValue);
              return;
            }
            if (codes.length > 1) {
              finish("Tunjukkan satu tiket saja lalu pindai ulang.");
              return;
            }
            if (!closed) timer = window.setTimeout(scan, 250);
          } catch {
            finish("QR tidak terbaca. Coba lagi atau masukkan kode tiket.");
          }
        }
        void scan();
      } catch {
        finish("Kamera tidak tersedia. Periksa izin kamera atau masukkan kode tiket.");
      }
    }
    document.addEventListener("visibilitychange", hide);
    void start();
    return () => {
      document.removeEventListener("visibilitychange", hide);
      release();
    };
  }, []);
  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label="Kamera pemindai tiket"
      className="mx-auto aspect-video w-full max-w-md rounded-xl bg-slate-950 object-contain"
    />
  );
}

export function AttendanceScanner({
  players,
  checked,
  busy,
  onCheckIn,
}: {
  players: Player[];
  checked: ReadonlySet<string>;
  busy: boolean;
  onCheckIn: (id: string) => Promise<unknown>;
}) {
  const [camera, setCamera] = useState(false);
  const [code, setCode] = useState("");
  const [selected, select] = useState<Player | null>(null);
  const [message, say] = useState("");
  const candidate = players.find((p) => p.id === selected?.id && p.code === selected.code);
  function check(raw: string) {
    setCamera(false);
    select(null);
    const value = raw.trim().toUpperCase();
    const matches = players.filter((p) => p.code.toUpperCase() === value);
    const player = matches[0];
    if (!/^[A-Z0-9_-]{4,64}$/.test(value) || !player || matches.length !== 1) {
      say("Tiket tidak cocok. Periksa jadwal dan status konfirmasi.");
      return;
    }
    setCode(player.code);
    if (checked.has(player.id)) {
      say(player.player_name + " sudah hadir.");
      return;
    }
    say("");
    select(player);
  }
  async function submit() {
    if (!candidate || busy || checked.has(candidate.id)) return;
    try {
      await onCheckIn(candidate.id);
      say(candidate.player_name + " tercatat hadir.");
      setCode("");
      select(null);
    } catch {
      select(null);
      say("Periksa daftar hadir dan status tiket sebelum mencoba lagi.");
    }
  }
  return (
    <section
      aria-label="Absensi QR"
      className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/50 p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="font-bold text-[#0f2544]">Absensi QR</h4>
          <p className="text-xs text-slate-600">
            Gunakan QR tiket terkonfirmasi untuk jadwal yang dipilih.
          </p>
        </div>
        <Button
          type="button"
          disabled={busy}
          onClick={() => {
            select(null);
            say("");
            setCode("");
            setCamera(!camera);
          }}
        >
          <ScanLine />
          {camera ? "Tutup kamera" : "Pindai QR"}
        </Button>
      </div>
      {camera ? (
        <Camera
          stop={(note, raw) => {
            setCamera(false);
            if (raw !== undefined) check(raw);
            else say(note);
          }}
        />
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) check(code);
          }}
        >
          <input
            className="h-11 min-w-0 flex-1 rounded-lg border bg-white px-3 text-sm uppercase"
            aria-label="Kode tiket"
            autoComplete="off"
            placeholder="NBC-XXXXXX"
            maxLength={64}
            value={code}
            disabled={busy}
            onChange={(e) => {
              setCode(e.target.value);
              select(null);
              say("");
            }}
          />
          <Button type="submit" variant="outline" disabled={busy || !code.trim()}>
            Periksa
          </Button>
        </form>
      )}
      {selected && !busy && (!candidate || checked.has(selected.id)) ? (
        <p role="status">Status tiket berubah. Periksa kembali.</p>
      ) : candidate ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white p-3">
          <div>
            <strong>{candidate.player_name}</strong>
            <p className="text-sm">{candidate.code} · Cocokkan nama dengan Pemain.</p>
          </div>
          <Button type="button" disabled={busy} onClick={submit}>
            {busy ? "Menyimpan…" : "Catat hadir"}
          </Button>
        </div>
      ) : null}
      {message && (
        <p role="status" className="text-sm font-semibold text-[#0f2544]">
          {message}
        </p>
      )}
    </section>
  );
}
