import { Hammer } from "lucide-react";
import { Card, PageHeader, rs } from "../ui";
import { customers } from "../data/data";

export function Customers() {
  return (
    <>
      <PageHeader crumb="Customers" title="Customers" sub="People who buy from your nursery" />
      <Card>
        <table className="w-full text-left">
          <thead><tr className="text-xs text-mute">{["Name", "City", "Orders", "Total spent"].map((h) => <th key={h} className="px-5 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-line">
            {customers.map((c) => (
              <tr key={c.name} className="hover:bg-f50"><td className="px-5 py-3.5 font-semibold">{c.name}</td><td className="px-5">{c.city}</td><td className="num px-5">{c.orders}</td><td className="num px-5">{rs(c.spent)}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

export function Soon({ title }: { title: string }) {
  return (
    <>
      <PageHeader crumb={title} title={title} sub="Not part of this design pass yet" />
      <Card className="grid place-items-center gap-2 p-16 text-center text-mute"><Hammer size={28} /><p>{title} screen is next on the build list.</p></Card>
    </>
  );
}
