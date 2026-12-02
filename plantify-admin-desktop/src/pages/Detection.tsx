import { useRef, useState } from "react";
import { CheckCircle2, ImagePlus, Loader2, UploadCloud } from "lucide-react";
import { Btn, Card, PageHeader, PlantArt } from "../ui";
import { detectCatalog } from "../data/data";

const related = [{ n: "Pothos", k: "round" as const }, { n: "Philodendron", k: "round" as const }, { n: "Spider Plant", k: "spike" as const }];

export default function Detection() {
  const input = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<(typeof detectCatalog)[number] | null>(null);
  const [err, setErr] = useState("");

  function pick(f?: File) {
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type) || f.size > 5 * 1024 * 1024) return setErr("Use a JPG or PNG up to 5 MB.");
    setErr(""); setRes(null); setBusy(true);
    setImg(URL.createObjectURL(f));
    // shortcut: mock classifier picks by file size; swap for the real model/API call when the backend is ready
    setTimeout(() => { setRes(detectCatalog[f.size % detectCatalog.length]); setBusy(false); }, 1100);
  }

  return (
    <>
      <PageHeader crumb="AI Features / Plant Detection" title="AI Plant Detection" sub="Identify plants and get care recommendations" />
      <div className="grid grid-cols-[1fr_1fr_300px] items-start gap-5">
        <Card
          className="p-5"
        >
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}
            className="grid min-h-80 place-items-center rounded-xl border-2 border-dashed border-f200 bg-f50 p-6 text-center"
          >
            {img ? <img src={img} alt="Uploaded plant" className="max-h-72 rounded-xl object-contain" /> : (
              <div>
                <UploadCloud size={44} className="mx-auto mb-3 text-f700" strokeWidth={1.5} />
                <p className="font-semibold">Upload a plant photo</p><p className="text-sm text-mute">or drag and drop</p>
                <p className="mt-1 text-xs text-mute">Supports JPG, PNG (max 5 MB)</p>
              </div>
            )}
          </div>
          <input ref={input} type="file" accept="image/jpeg,image/png" hidden onChange={(e) => pick(e.target.files?.[0])} />
          <Btn className="mt-4 w-full" onClick={() => input.current?.click()}><ImagePlus size={16} />{img ? "Choose another image" : "Choose Image"}</Btn>
          {err && <p role="alert" className="mt-2 text-sm text-red-700">{err}</p>}
        </Card>

        <Card className="p-5">
          {busy && <div className="grid min-h-80 place-items-center text-mute"><p className="flex items-center gap-2"><Loader2 size={18} className="animate-spin" />Analysing photo…</p></div>}
          {!busy && !res && <div className="grid min-h-80 place-items-center text-center text-mute">Results appear here after you upload a photo.</div>}
          {res && (
            <>
              <p className="flex items-center gap-2 font-bold text-f700"><CheckCircle2 size={20} />Plant identified</p>
              <h2 className="mt-3 text-2xl font-bold">{res.name}</h2>
              <p className="text-sm text-mute italic">{res.sci}</p>
              <div className="mt-4"><div className="mb-1 flex justify-between text-sm"><span className="text-mute">Confidence</span><b className="num">{res.conf}%</b></div>
                <div className="h-2 rounded-full bg-f100"><div className="h-2 rounded-full bg-f600" style={{ width: res.conf + "%" }} /></div></div>
              <h3 className="mt-5 mb-2 font-bold">Care tips</h3>
              <ul className="space-y-2 text-sm">{res.tips.map((t) => <li key={t} className="flex gap-2"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-f600" />{t}</li>)}</ul>
            </>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-base font-bold">Related plants</h2>
          <div className="grid grid-cols-2 gap-3">
            {related.map((r) => (
              <div key={r.n} className="rounded-xl border border-line p-2 text-center"><PlantArt kind={r.k} className="h-16 w-full rounded-lg bg-f50" /><p className="mt-1 text-xs font-medium">{r.n}</p></div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
