// PROTOTYPE: three plan-list layouts on one route, switched with ?variant=A|B|C. Throwaway.
import { useState } from "react";
import { PrototypeSwitcher } from "./PrototypeSwitcher";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS = [
  { key: "A", name: "Spreadsheet", C: VariantA },
  { key: "B", name: "Shop cards", C: VariantB },
  { key: "C", name: "Data × validity matrix", C: VariantC },
];

export default function PlansPrototype() {
  const [v, setV] = useState(() => new URLSearchParams(location.search).get("variant")?.toUpperCase() ?? "A");
  const change = (k: string) => {
    const u = new URL(location.href);
    u.searchParams.set("variant", k);
    history.replaceState(null, "", u);
    setV(k);
    window.scrollTo(0, 0);
  };
  const { C } = VARIANTS.find((x) => x.key === v) ?? VARIANTS[0];
  return (
    <>
      <C key={v} />
      <PrototypeSwitcher variants={VARIANTS} current={v} onChange={change} />
    </>
  );
}
