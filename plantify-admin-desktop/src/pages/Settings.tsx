import { useState } from "react";
import { Check, Sprout } from "lucide-react";
import { Btn, Card, PageHeader, Toggle, cx } from "../ui";

const tabs = ["General", "Website", "Mobile App", "Irrigation", "AI & ML", "Notifications", "Users & Roles"];
const mods = ["Smart Irrigation Module", "AI Plant Detection", "Sales Prediction", "Plant Rentals", "Online Delivery"];

export default function Settings() {
  const [tab, setTab] = useState("General");
  const [on, setOn] = useState<Record<string, boolean>>(Object.fromEntries(mods.map((m) => [m, true])));
  const [saved, setSaved] = useState(false);
  const field = "mt-1 h-10 w-full rounded-xl border border-line bg-white px-3 text-sm";

  return (
    <>
      <PageHeader crumb="Settings" title="System Settings" sub="Configure your Plantify platform"
        action={<Btn onClick={() => { setSaved(true); setTimeout(() => setSaved(false), 1800); }}>{saved ? <><Check size={16} />Saved</> : "Save Changes"}</Btn>} />
      <div role="tablist" className="mb-5 flex gap-1 border-b border-line">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={cx("-mb-px cursor-pointer border-b-2 px-4 pb-3 text-sm font-medium transition-colors", tab === t ? "border-f600 text-f800" : "border-transparent text-mute hover:text-ink")}>{t}</button>
        ))}
      </div>
      {tab !== "General" ? (
        <Card className="p-10 text-center text-mute">{tab} settings will appear here.</Card>
      ) : (
        <div className="grid grid-cols-[1fr_1fr] items-start gap-5">
          <div className="space-y-5">
            <Card className="p-5">
              <h2 className="mb-3 text-base font-bold">General Settings</h2>
              <label className="mb-3 block text-xs font-semibold text-mute">Business name<input defaultValue="Plantify" className={field} /></label>
              <label className="mb-3 block text-xs font-semibold text-mute">Email address<input type="email" defaultValue="info@plantify.pk" className={field} /></label>
              <label className="block text-xs font-semibold text-mute">Timezone<select defaultValue="Asia/Karachi" className={field}><option>Asia/Karachi</option><option>UTC</option></select></label>
            </Card>
            <Card className="flex items-center gap-5 p-5">
              <span className="grid h-20 w-20 place-items-center rounded-2xl bg-f900 text-white"><Sprout size={36} /></span>
              <div><p className="text-2xl font-extrabold text-f800">Plantify</p><Btn variant="ghost" className="mt-2 min-h-9">Change logo</Btn></div>
            </Card>
          </div>
          <Card className="p-5">
            <h2 className="mb-1 text-base font-bold">System Features</h2>
            <ul className="divide-y divide-line">
              {mods.map((m) => (
                <li key={m} className="flex items-center justify-between py-3.5"><span className="font-medium">{m}</span><Toggle label={m} on={on[m]} onChange={(v) => setOn({ ...on, [m]: v })} /></li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
