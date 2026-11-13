"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Building2,
  Search,
  SlidersHorizontal,
  Bookmark,
  X,
  BadgeCheck,
  GitCompareArrows,
} from "lucide-react";
import { apiGet } from "@/lib/api";
import { exportCsv } from "@/lib/export-csv";
import { COUNTRY_OPTIONS } from "@/lib/catalog-options";
import { companyProfileHref } from "@/lib/entity";
import { PublicHeader } from "@/components/public-header";
import { PublicFooter } from "@/components/public-footer";
import { Input } from "@/components/ui/input";
import { Pagination } from "@/components/ui/pagination";
import { Modal } from "@/components/ui/modal";
import type { Category } from "@/lib/types";

type Company = {
  id: string;
  name: string;
  type?: string;
  city?: string;
  state?: string;
  country?: string;
  description?: string;
  verification_status?: string;
  business?: {
    rating?: number;
    total_reviews?: number;
    founded_year?: number;
    employee_count_range?: string;
    revenue_range?: string;
    establishment_nature?: string;
    key_products?: string[];
    offers_logistics?: boolean;
  };
};
const defaults = {
  q: "",
  type: "",
  country: "",
  state: "",
  city: "",
  category: "",
  verification: "",
  min_rating: "",
  founded_before: "",
  employees: "",
  revenue: "",
  certification: "",
  has_products: "",
  offers_logistics: "",
  sort: "name",
};
type Filters = typeof defaults;
type Saved = { name: string; filters: Filters };
const types = [
  "Buyer",
  "Supplier",
  "Manufacturer",
  "Distributor",
  "Exporter",
  "Importer",
  "ServiceProvider",
  "LogisticsPartner",
  "WarehouseOperator",
];
const employees = ["<50", "50-200", "200-500", "500-1000", "1000_plus"];
const revenues = ["<1_cr", "1-10_cr", "10-50_cr", "50-100_cr", "100_cr_plus"];
const moneyLabel = (v?: string) =>
  v ? `${v.replaceAll("_", " ").replace("plus", "+")} INR` : "Not listed";
const flatten = (rows: Category[]): Category[] =>
  rows.flatMap((c) => [c, ...flatten(c.children || [])]);

export default function CompanyFinder() {
  const [filters, setFilters] = useState<Filters>(defaults);
  const [page, setPage] = useState(1);
  const [ready, setReady] = useState(false);
  const [rows, setRows] = useState<Company[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [shortlist, setShortlist] = useState<Company[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [savedName, setSavedName] = useState("");
  const [showShortlist, setShowShortlist] = useState(false);
  const [compare, setCompare] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initial = { ...defaults };
    for (const key of Object.keys(initial) as (keyof Filters)[])
      initial[key] = params.get(key) || defaults[key];
    setFilters(initial);
    setPage(Math.max(1, Math.min(100000, Number(params.get("page")) || 1)));
    try {
      const stored = JSON.parse(
        localStorage.getItem("indnet-company-shortlist") || "[]",
      );
      if (Array.isArray(stored))
        setShortlist(
          stored
            .filter(
              (c) => typeof c.id === "string" && typeof c.name === "string",
            )
            .slice(0, 50),
        );
      const searches = JSON.parse(
        localStorage.getItem("indnet-company-searches") || "[]",
      );
      if (Array.isArray(searches))
        setSaved(
          searches
            .filter(
              (s) =>
                typeof s.name === "string" &&
                s.filters &&
                typeof s.filters === "object",
            )
            .slice(0, 20),
        );
    } catch {
      /* Storage is optional; discovery still works. */
    }
    setReady(true);
    void apiGet<Category[] | { categories: Category[] }>(
      "/public/catalog/categories/tree",
    )
      .then((data) =>
        setCategories(
          flatten(Array.isArray(data) ? data : data.categories || []),
        ),
      )
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!ready) return;
    const seq = ++sequence.current;
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      const params: Record<string, string | number> = { page, limit: 24 };
      const url = new URLSearchParams();
      for (const [key, value] of Object.entries(filters))
        if (value) {
          params[key] = value;
          url.set(key, value);
        }
      if (page > 1) url.set("page", String(page));
      window.history.replaceState(null, "", `/find?${url}`);
      void apiGet<{
        organizations: Company[];
        total: number;
        totalPages: number;
      }>("/public/organizations/directory", params)
        .then((data) => {
          if (seq !== sequence.current) return;
          setRows(data.organizations);
          setTotal(data.total);
          setPages(data.totalPages);
        })
        .catch(() => {
          if (seq === sequence.current) {
            setRows([]);
            setError(
              "Companies could not be loaded. Check your filters or retry.",
            );
          }
        })
        .finally(() => {
          if (seq === sequence.current) setLoading(false);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      ++sequence.current;
    };
  }, [filters, page, ready, retry]);
  function persist(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      setNotice(
        "Browser storage is unavailable. Changes remain for this visit only.",
      );
    }
  }
  function toggle(company: Company) {
    const next = shortlist.some((c) => c.id === company.id)
      ? shortlist.filter((c) => c.id !== company.id)
      : [...shortlist, company];
    if (next.length > 50) {
      setNotice(
        "Shortlist holds up to 50 companies. Remove one to add another.",
      );
      return;
    }
    setShortlist(next);
    persist("indnet-company-shortlist", next);
  }
  function change(key: keyof Filters, value: string) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  }
  const select = (
    key: keyof Filters,
    label: string,
    options: { value: string; label: string }[],
  ) => (
    <label className="block text-sm" key={key}>
      {label}
      <select
        className="mt-1 w-full border border-slate-300 bg-white p-2"
        value={filters[key]}
        onChange={(e) => change(key, e.target.value)}
      >
        <option value="">All</option>
        {options.map((o) => (
          <option value={o.value} key={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
  const options = (values: string[]) =>
    values.map((value) => ({ value, label: value.replaceAll("_", " ") }));
  const displayed = showShortlist ? shortlist : rows;
  const selected = compare
    .map(
      (id) =>
        rows.find((c) => c.id === id) || shortlist.find((c) => c.id === id),
    )
    .filter((c): c is Company => Boolean(c));
  const active = Object.entries(filters).filter(
    ([key, value]) => key !== "sort" && value,
  );
  const button =
    "border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100 disabled:opacity-40";
  const compareRows: [string, (c: Company) => string][] = [
    ["Business type", (c) => c.type || "Not listed"],
    [
      "Location",
      (c) =>
        [c.city, c.state, c.country].filter(Boolean).join(", ") || "Not listed",
    ],
    ["Verification", (c) => c.verification_status || "unverified"],
    [
      "Rating",
      (c) =>
        Number(c.business?.total_reviews) > 0
          ? `${c.business?.rating}/5 (${c.business?.total_reviews} reviews)`
          : "No reviews",
    ],
    ["Founded", (c) => String(c.business?.founded_year || "Not listed")],
    ["Employees", (c) => c.business?.employee_count_range || "Not listed"],
    ["Revenue range", (c) => moneyLabel(c.business?.revenue_range)],
    ["Nature", (c) => c.business?.establishment_nature || "Not listed"],
    ["Products", (c) => c.business?.key_products?.join(", ") || "Not listed"],
    [
      "Logistics services",
      (c) =>
        c.business
          ? c.business.offers_logistics
            ? "Offered"
            : "Not offered"
          : "Not listed",
    ],
  ];
  return (
    <>
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-8 text-slate-900">
        <div className="mb-6 flex flex-wrap justify-between gap-4">
          <div>
            <p className="text-sm text-slate-500">Find · Company network</p>
            <h1 className="text-3xl font-semibold">
              Find your next business partner
            </h1>
            <p className="mt-2 text-slate-600">
              Discover companies, compare their public profiles and start a
              business conversation.
            </p>
          </div>
          <Link href="/search" className={button}>
            Find products & services
          </Link>
        </div>
        <div className="mb-5 flex flex-wrap items-end gap-3">
          <div className="min-w-60 flex-1">
            <Input
              label="Company, product or location"
              value={filters.q}
              maxLength={200}
              onChange={(e) => change("q", e.target.value)}
              placeholder="Search companies or what they sell"
            />
          </div>
          <button
            className={button}
            onClick={() => setShowShortlist((v) => !v)}
          >
            <Bookmark className="mr-1 inline h-4 w-4" />
            {showShortlist ? "All companies" : "Shortlist"} ({shortlist.length})
          </button>
          <button
            className={button}
            disabled={selected.length < 2}
            onClick={() => setCompareOpen(true)}
          >
            <GitCompareArrows className="mr-1 inline h-4 w-4" />
            Compare ({selected.length}/4)
          </button>
          <button
            className={button}
            disabled={(loading && !showShortlist) || !displayed.length}
            onClick={() =>
              exportCsv("company-discovery.csv", [
                [
                  "Company",
                  "Type",
                  "City",
                  "State",
                  "Country",
                  "Verification",
                  "Profile",
                ],
                ...displayed.map((c) => [
                  c.name,
                  c.type,
                  c.city,
                  c.state,
                  c.country,
                  c.verification_status,
                  `${window.location.origin}${companyProfileHref(c.id)}`,
                ]),
              ])
            }
          >
            Export {showShortlist ? "shortlist" : "page"}
          </button>
        </div>
        {notice && (
          <p role="status" className="mb-4 bg-amber-50 p-3">
            {notice}
            <button className="ml-3 underline" onClick={() => setNotice("")}>
              Dismiss
            </button>
          </p>
        )}
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          <aside className="space-y-4 rounded border bg-slate-50 p-4">
            <div className="flex justify-between">
              <h2 className="font-semibold">
                <SlidersHorizontal className="mr-1 inline h-4 w-4" />
                Filters
              </h2>
              <button
                className="text-sm underline"
                onClick={() => {
                  setFilters(defaults);
                  setPage(1);
                }}
              >
                Reset
              </button>
            </div>
            {select("type", "Business type", options(types))}
            {select("country", "Country", COUNTRY_OPTIONS)}
            <Input
              label="State / province (exact)"
              value={filters.state}
              maxLength={100}
              onChange={(e) => change("state", e.target.value)}
            />
            <Input
              label="City (exact)"
              value={filters.city}
              maxLength={100}
              onChange={(e) => change("city", e.target.value)}
            />
            {select(
              "category",
              "Product category",
              categories.map((c) => ({ value: c.id, label: c.name })),
            )}
            {select(
              "verification",
              "Verification",
              options([
                "verified",
                "unverified",
                "pending",
                "under_review",
                "expired",
              ]),
            )}
            {select(
              "min_rating",
              "Minimum rating",
              options(["1", "2", "3", "4", "5"]),
            )}
            {select("employees", "Employee count", options(employees))}
            {select(
              "revenue",
              "Annual revenue (INR)",
              revenues.map((value) => ({ value, label: moneyLabel(value) })),
            )}
            <Input
              label="Established by year"
              type="number"
              min={1700}
              max={2100}
              value={filters.founded_before}
              onChange={(e) => change("founded_before", e.target.value)}
            />
            {select(
              "certification",
              "Current certification",
              options([
                "any",
                "iso_9001",
                "iso_14001",
                "iso_45001",
                "iso_27001",
                "bis",
                "fssai",
                "ce_marking",
              ]),
            )}
            {select("has_products", "Published products", [
              { value: "true", label: "Has public products" },
              { value: "false", label: "No matching public products" },
            ])}
            {select("offers_logistics", "Offers logistics", [
              { value: "true", label: "Yes" },
              { value: "false", label: "No" },
            ])}
            <p className="text-xs text-slate-500">
              Filters match published data. Missing information is not a
              negative rating. Certification listing does not imply platform
              verification.
            </p>
          </aside>
          <section className="min-w-0">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <p role="status" aria-live="polite">
                {showShortlist
                  ? `${shortlist.length} saved companies`
                  : loading
                    ? "Searching companies…"
                    : `${total.toLocaleString()} matching companies`}
              </p>
              {select("sort", "Sort", [
                { value: "name", label: "Company name A–Z" },
                { value: "newest", label: "Newest registered" },
                { value: "oldest", label: "Oldest registered" },
                { value: "rating", label: "Highest rating" },
              ])}
            </div>
            <div className="mb-4 flex flex-wrap gap-2">
              {active.map(([key, value]) => (
                <button
                  className="rounded-full border bg-slate-50 px-3 py-1 text-xs"
                  key={key}
                  onClick={() => change(key as keyof Filters, "")}
                >
                  {key.replaceAll("_", " ")}:{" "}
                  {key === "category"
                    ? categories.find((c) => c.id === value)?.name || value
                    : value}{" "}
                  <X className="inline h-3 w-3" />
                </button>
              ))}
            </div>
            <div className="mb-5 rounded border p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Save this search on this browser"
                    value={savedName}
                    maxLength={80}
                    onChange={(e) => setSavedName(e.target.value)}
                    placeholder="e.g. Verified Pune manufacturers"
                  />
                </div>
                <button
                  className={button}
                  disabled={!savedName.trim()}
                  onClick={() => {
                    const next = [
                      { name: savedName.trim(), filters },
                      ...saved.filter((s) => s.name !== savedName.trim()),
                    ].slice(0, 20);
                    setSaved(next);
                    persist("indnet-company-searches", next);
                    setSavedName("");
                  }}
                >
                  Save search
                </button>
                <button
                  className={button}
                  onClick={() => {
                    void navigator.clipboard
                      ?.writeText(window.location.href)
                      .then(() => setNotice("Search link copied."))
                      .catch(() =>
                        setNotice(
                          "Copy the address from your browser to share this search.",
                        ),
                      );
                  }}
                >
                  Copy search link
                </button>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {saved.map((s) => (
                  <span key={s.name} className="border px-2 py-1 text-xs">
                    <button
                      className="underline"
                      onClick={() => {
                        setFilters({ ...defaults, ...s.filters });
                        setPage(1);
                        setShowShortlist(false);
                      }}
                    >
                      {s.name}
                    </button>
                    <button
                      aria-label={`Delete saved search ${s.name}`}
                      className="ml-2"
                      onClick={() => {
                        const next = saved.filter((v) => v.name !== s.name);
                        setSaved(next);
                        persist("indnet-company-searches", next);
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
            {!showShortlist && error ? (
              <div role="alert" className="border border-red-200 p-5">
                {error}
                <button
                  className={`${button} ml-3`}
                  onClick={() => setRetry((r) => r + 1)}
                >
                  Retry
                </button>
              </div>
            ) : loading && !showShortlist ? (
              <div className="p-12 text-center">Loading company network…</div>
            ) : (
              <>
                {!displayed.length && (
                  <div className="border p-12 text-center">
                    <Search className="mx-auto mb-3 h-8 w-8 text-slate-400" />
                    <h2 className="font-semibold">
                      {showShortlist
                        ? "Your shortlist is empty"
                        : "No companies match these filters"}
                    </h2>
                    <p className="mt-2 text-slate-600">
                      {showShortlist
                        ? "Save companies to review and compare them later on this browser."
                        : "Try a broader location, fewer filters or another product name."}
                    </p>
                  </div>
                )}
                <div className="grid gap-4 md:grid-cols-2">
                  {displayed.map((c) => (
                    <article
                      className="flex flex-col rounded border bg-white p-5"
                      key={c.id}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Building2 className="h-8 w-8 shrink-0 text-slate-400" />
                        <button
                          className={button}
                          aria-pressed={shortlist.some((s) => s.id === c.id)}
                          onClick={() => toggle(c)}
                        >
                          {shortlist.some((s) => s.id === c.id)
                            ? "Saved ✓"
                            : "Shortlist"}
                        </button>
                      </div>
                      <Link
                        className="mt-3 text-xl font-semibold hover:underline"
                        href={companyProfileHref(c.id)!}
                      >
                        {c.name}
                      </Link>
                      <p className="text-sm text-slate-600">
                        {c.type || "Company"} ·{" "}
                        {[c.city, c.state, c.country]
                          .filter(Boolean)
                          .join(", ") || "Location not listed"}
                      </p>
                      <p className="my-2 text-sm">
                        {c.verification_status === "verified" ? (
                          <>
                            <BadgeCheck className="mr-1 inline h-4 w-4 text-emerald-600" />
                            Verified business
                          </>
                        ) : (
                          `Verification: ${c.verification_status || "unverified"}`
                        )}
                      </p>
                      <p className="line-clamp-3 text-sm text-slate-600">
                        {c.description ||
                          "Open the public profile to learn more about this company."}
                      </p>
                      <dl className="my-4 grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <dt className="text-slate-500">Founded</dt>
                          <dd>{c.business?.founded_year || "Not listed"}</dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Employees</dt>
                          <dd>
                            {c.business?.employee_count_range || "Not listed"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Rating</dt>
                          <dd>
                            {Number(c.business?.total_reviews) > 0
                              ? `${c.business?.rating}/5 · ${c.business?.total_reviews} reviews`
                              : "No reviews yet"}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-slate-500">Nature</dt>
                          <dd>
                            {c.business?.establishment_nature || "Not listed"}
                          </dd>
                        </div>
                      </dl>
                      {Boolean(c.business?.key_products?.length) && (
                        <p className="mb-3 text-xs text-slate-600">
                          Products:{" "}
                          {c.business?.key_products?.slice(0, 6).join(", ")}
                        </p>
                      )}
                      <div className="mt-auto flex flex-wrap items-center gap-3">
                        <Link
                          className={button}
                          href={companyProfileHref(c.id)!}
                        >
                          View profile & enquire
                        </Link>
                        <label className="text-sm">
                          <input
                            type="checkbox"
                            className="mr-1"
                            checked={compare.includes(c.id)}
                            onChange={(e) => {
                              if (e.target.checked && compare.length >= 4) {
                                setNotice(
                                  "Compare up to four companies at a time.",
                                );
                                return;
                              }
                              setCompare((ids) =>
                                e.target.checked
                                  ? [...ids, c.id]
                                  : ids.filter((id) => id !== c.id),
                              );
                              if (
                                e.target.checked &&
                                !shortlist.some((s) => s.id === c.id)
                              )
                                toggle(c);
                            }}
                          />
                          Compare
                        </label>
                      </div>
                    </article>
                  ))}
                </div>
                {!showShortlist && (
                  <div className="mt-6">
                    <Pagination
                      currentPage={page}
                      totalPages={pages}
                      onPageChange={(p) => {
                        setPage(p);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                    />
                  </div>
                )}
              </>
            )}
            {showShortlist && (
              <p className="mt-4 text-xs text-slate-500">
                Shortlists and saved searches stay on this browser. Saved
                company details are snapshots; open profiles to confirm current
                information.
              </p>
            )}
          </section>
        </div>
        <Modal
          isOpen={compareOpen}
          onClose={() => setCompareOpen(false)}
          title="Compare business partners"
          size="xl"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  <th className="p-3">Public profile</th>
                  {selected.map((c) => (
                    <th className="min-w-44 p-3" key={c.id}>
                      <Link
                        className="underline"
                        href={companyProfileHref(c.id)!}
                      >
                        {c.name}
                      </Link>
                      <button
                        className="ml-2"
                        aria-label={`Remove ${c.name} from comparison`}
                        onClick={() =>
                          setCompare((ids) => ids.filter((id) => id !== c.id))
                        }
                      >
                        ×
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {compareRows.map(([label, value]) => (
                  <tr className="border-t" key={label}>
                    <th className="p-3 font-medium">{label}</th>
                    {selected.map((c) => (
                      <td className="p-3" key={c.id}>
                        {value(c)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            Compare published information and confirm requirements directly with
            each company before trading.
          </p>
        </Modal>
      </main>
      <PublicFooter />
    </>
  );
}
