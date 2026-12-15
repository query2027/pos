import { useT } from "../lib/i18n";

interface LiveField {
  label: string;
  value: string | null;
  big?: boolean;
  mono?: boolean;
}

export function ScanLive({ fields }: { fields: LiveField[] }) {
  const t = useT();
  return (
    <dl className="scan-live mt16">
      {fields.map((f) => (
        <div key={f.label} className={`scan-live-row${f.value ? " in" : ""}${f.big ? " big" : ""}`}>
          <dt>{t(f.label)}</dt>
          <dd className={f.mono ? "mono" : undefined}>
            {f.value ?? (
              <>
                <i className="scan-live-bar" aria-hidden="true" />
                <span className="vh">{t("Reading…")}</span>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
