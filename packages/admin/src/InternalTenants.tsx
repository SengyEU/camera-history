import { useEffect, useState, type FormEvent } from "react";
import { api, ApiError, type CreateInternalTenantResult, type InternalTenant } from "./api";
import { SLUG_RE, slugify } from "./slug";

const PACKAGES = [
  { code: "solo", label: "Solo" },
  { code: "starter", label: "Starter" },
  { code: "plus", label: "Plus" },
  { code: "pro", label: "Pro" },
  { code: "network", label: "Network" },
] as const;

function dateLabel(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" });
}

function errorMessage(error: unknown): string {
  return error instanceof ApiError || error instanceof Error ? error.message : "Something went wrong";
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="secondary"
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        });
      }}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export function InternalTenantsPage({
  mode,
  onOpenTenant,
}: {
  mode: "list" | "create";
  onOpenTenant: (id: string) => Promise<void>;
}) {
  if (mode === "create") return <CreateTenant onOpenTenant={onOpenTenant} />;
  return <TenantList onOpenTenant={onOpenTenant} />;
}

function TenantList({ onOpenTenant }: { onOpenTenant: (id: string) => Promise<void> }) {
  const [query, setQuery] = useState("");
  const [tenants, setTenants] = useState<InternalTenant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = (value: string) => {
    setLoading(true);
    setError(null);
    api
      .listInternalTenants(value)
      .then(setTenants)
      .catch((err: unknown) => setError(errorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load("");
  }, []);

  const open = async (id: string) => {
    setOpening(id);
    setError(null);
    try {
      await onOpenTenant(id);
    } catch (err) {
      setError(errorMessage(err));
      setOpening(null);
    }
  };

  return (
    <section className="panel" data-testid="internal-tenants">
      <div className="page-head">
        <div className="page-head-copy">
          <p className="page-kicker">Internal</p>
          <h1>Tenants</h1>
          <p>Create a pilot tenant or open one to manage its cameras and groups.</p>
        </div>
        <div className="page-actions">
          <a className="button" href="#/internal/tenants/new" data-testid="internal-new-tenant">
            New tenant
          </a>
        </div>
      </div>

      <form
        className="internal-search"
        onSubmit={(event) => {
          event.preventDefault();
          load(query);
        }}
      >
        <label className="field">
          <span>Search</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Email, name or slug"
            data-testid="internal-search"
          />
        </label>
        <button type="submit" className="secondary">
          Search
        </button>
        <button
          type="button"
          className="link"
          onClick={() => {
            setQuery("");
            load("");
          }}
        >
          Reset
        </button>
      </form>

      {error && (
        <p className="error" data-testid="internal-error">
          {error}
        </p>
      )}

      {loading ? (
        <p className="empty-state">Loading tenants…</p>
      ) : tenants.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">No tenants found</p>
          <p>Try a different email or create a new pilot tenant.</p>
        </div>
      ) : (
        <table className="cameras" data-testid="internal-tenant-table">
          <thead>
            <tr>
              <th>Tenant</th>
              <th>Owner</th>
              <th>Package</th>
              <th>Cameras</th>
              <th>Pilot until</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {tenants.map((tenant) => (
              <tr key={tenant.id} data-testid={`internal-tenant-${tenant.slug}`}>
                <td>
                  <span className="cell-name">{tenant.name}</span>
                  <br />
                  <span className="camera-slug">{tenant.slug}</span>
                </td>
                <td>{tenant.ownerEmail ?? "—"}</td>
                <td>{tenant.packageCode}</td>
                <td>{tenant.cameraCount}</td>
                <td>{tenant.isPilot ? dateLabel(tenant.pilotUntil) : "—"}</td>
                <td>
                  <button
                    type="button"
                    className="secondary"
                    disabled={opening === tenant.id}
                    onClick={() => void open(tenant.id)}
                  >
                    {opening === tenant.id ? "Opening…" : "Open tenant"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function CreateTenant({ onOpenTenant }: { onOpenTenant: (id: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [email, setEmail] = useState("");
  const [packageCode, setPackageCode] = useState("starter");
  const [isPilot, setIsPilot] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreateInternalTenantResult | null>(null);
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    if (!slugTouched) setSlug(slugify(name));
  }, [name, slugTouched]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    if (!name.trim()) return setError("Enter the company name.");
    if (!SLUG_RE.test(slug)) return setError("Use lowercase letters, numbers and dashes for the workspace URL.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Enter a valid email address.");
    setSubmitting(true);
    try {
      const created = await api.createInternalTenant({
        name: name.trim(),
        slug,
        email: email.trim().toLowerCase(),
        packageCode,
        isPilot,
      });
      setResult(created);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const open = async () => {
    if (!result) return;
    setOpening(true);
    setError(null);
    try {
      await onOpenTenant(result.tenant.id);
    } catch (err) {
      setError(errorMessage(err));
      setOpening(false);
    }
  };

  if (result) {
    return (
      <section className="panel" data-testid="internal-tenant-created">
        <div className="page-head">
          <div className="page-head-copy">
            <p className="page-kicker">Internal</p>
            <h1>Tenant created</h1>
            <p>No verification email was sent. Share the password with the pilot, or open the tenant yourself.</p>
          </div>
        </div>

        <dl className="internal-summary">
          <div>
            <dt>Tenant</dt>
            <dd>{result.tenant.name}</dd>
          </div>
          <div>
            <dt>Workspace</dt>
            <dd>{result.tenant.slug}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{result.user.email}</dd>
          </div>
          <div>
            <dt>Package</dt>
            <dd>{result.tenant.packageCode}</dd>
          </div>
          <div>
            <dt>Pilot</dt>
            <dd>{result.tenant.isPilot ? `until ${dateLabel(result.tenant.pilotUntil)}` : "no"}</dd>
          </div>
        </dl>

        <div className="internal-password">
          <span>Demo password</span>
          <code data-testid="internal-password">{result.password}</code>
          <CopyButton value={result.password} />
        </div>

        <div className="form-actions">
          <button type="button" onClick={() => void open()} disabled={opening}>
            {opening ? "Opening…" : "Open tenant"}
          </button>
          <a className="button secondary" href="#/internal/tenants">
            Back to tenants
          </a>
          <button type="button" className="link" onClick={() => setResult(null)}>
            Create another
          </button>
        </div>
        {error && <p className="error">{error}</p>}
      </section>
    );
  }

  return (
    <section className="panel" data-testid="internal-tenant-create">
      <div className="page-head">
        <div className="page-head-copy">
          <p className="page-kicker">Internal</p>
          <h1>New tenant</h1>
          <p>Create a pilot workspace without sending an email. The owner is verified immediately.</p>
        </div>
      </div>

      <form className="internal-form" onSubmit={submit} noValidate>
        <label className="field">
          <span>Company name</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={80}
            data-testid="internal-name"
          />
        </label>
        <label className="field">
          <span>Workspace URL</span>
          <input
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value);
            }}
            maxLength={40}
            data-testid="internal-slug"
          />
          <span className="field-hint">camera-history.com/admin — lowercase, numbers and dashes</span>
        </label>
        <label className="field">
          <span>Owner email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            data-testid="internal-email"
          />
        </label>
        <label className="field">
          <span>Package</span>
          <select
            value={packageCode}
            onChange={(event) => setPackageCode(event.target.value)}
            data-testid="internal-package"
          >
            {PACKAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>
        </label>
        <label className="internal-check">
          <input
            type="checkbox"
            checked={isPilot}
            onChange={(event) => setIsPilot(event.target.checked)}
            data-testid="internal-pilot"
          />
          <span>
            <strong>Pilot</strong>
            <span>Activate three months free and the pilot camera limits.</span>
          </span>
        </label>

        {error && (
          <p className="error" data-testid="internal-error">
            {error}
          </p>
        )}

        <div className="form-actions">
          <button type="submit" disabled={submitting} data-testid="internal-submit">
            {submitting ? "Creating…" : "Create tenant"}
          </button>
          <a className="button secondary" href="#/internal/tenants">
            Cancel
          </a>
        </div>
      </form>
    </section>
  );
}
