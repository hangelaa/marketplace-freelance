"use client";
import { AdminContext } from "./workspace-shell";
import { useContext, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Info, Plus, RefreshCw, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { dateText, moneyText, numberText, pricingLabels } from "@/lib/marketplace";
import type { CatalogItem, ProjectPage, Results, SearchSuggestions } from "@/types/marketplace";
import { useResource } from "./hooks";
import { EmptyState, ErrorState, LoadingState, PageHeading, StatusBadge } from "./primitives";

const emptyFilters = { search: "", category: "", skill: "", pricing_type: "", min_budget: "", max_budget: "", sort: "newest", page: 1 };
export function BrowseProjects() {
  const admin = useContext(AdminContext);
  const [search, setSearch] = useState(""); const [category, setCategory] = useState("");
  const [filters, setFilters] = useState(emptyFilters);
  const [query, setQuery] = useState(emptyFilters);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(previous => previous.search === search.trim() ? previous : { ...previous, search: search.trim(), page: 1 }), 350);
    return () => window.clearTimeout(timer);
  }, [search]);
  const params = new URLSearchParams({ page: String(query.page), page_size: "10" });
  if (query.search) params.set("q", query.search);
  if (query.category) params.set("category", query.category);
  for (const key of ["skill", "pricing_type", "min_budget", "max_budget", "sort"] as const) if (query[key]) params.set(key, query[key]);
  const resource = useResource<ProjectPage>(`projects/?${params}`);
  const categories = useResource<Results<CatalogItem>>("categories/");
  const skills = useResource<Results<CatalogItem>>("skills/");
  const suggestions = useResource<SearchSuggestions>(query.search ? `search/suggestions/?q=${encodeURIComponent(query.search)}` : null);
  function apply(event: FormEvent<HTMLFormElement>) { event.preventDefault(); setQuery({ ...filters, search: search.trim(), category, page: 1 }); }
  function clear() { setSearch(""); setCategory(""); setFilters(emptyFilters); setQuery(emptyFilters); }
  const filtered = !!(query.search || query.category || query.skill || query.pricing_type || query.min_budget || query.max_budget || query.sort !== "newest");
  const data = resource.data;
  const maxPage = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  return <div className="pm-page discover">
    <PageHeading eyebrow="بازار پیوند" title="کشف پروژه‌ها" />
    <div className="discover-note"><Info size={17} aria-hidden="true" />
      <span>برای پیدا کردن پروژه، عنوان یا توضیحات را جستجو کن. برای اعمال فیلترها «جستجوی پروژه» را بزن.</span>
      {!admin && <Link className="pm-link" href="/my/proposals/">پیشنهادهای من<ArrowLeft size={16} aria-hidden="true" /></Link>}
    </div>
    <section className="pm-panel" aria-labelledby="discover-filters">
      <div className="pm-panel-header">
        <h2 id="discover-filters">پروژه‌های باز</h2>
        <div className="pm-actions">
          <Button type="button" variant="ghost" title="تازه‌سازی" aria-label="تازه‌سازی" disabled={resource.loading} onClick={() => void resource.reload()}><RefreshCw className={resource.loading ? "animate-spin" : ""} aria-hidden="true" /></Button>
          {!admin && <Link className="pm-button" href="/my/projects/new/"><Plus aria-hidden="true" />پروژه جدید</Link>}
        </div>
      </div>
      <div className="pm-panel-body"><form onSubmit={apply} className="pm-filters">
        <div className="pm-field"><label htmlFor="discover-search">عنوان یا توضیحات پروژه</label><input type="search" id="discover-search" className="pm-input" value={search} onChange={event => setSearch(event.target.value)} placeholder="دنبال چه پروژه‌ای هستی؟" maxLength={200} /></div>
        <div className="pm-field"><label htmlFor="discover-category">دسته‌بندی</label><select id="discover-category" className="pm-input" value={category} onChange={event => setCategory(event.target.value)} disabled={categories.loading || !!categories.error}><option value="">همه دسته‌بندی‌ها</option>{categories.data?.results.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div className="pm-field"><label htmlFor="discover-skill">مهارت</label><select id="discover-skill" className="pm-input" value={filters.skill} onChange={event => setFilters({ ...filters, skill: event.target.value })} disabled={skills.loading || !!skills.error}><option value="">همه مهارت‌ها</option>{skills.data?.results.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>
        <div className="pm-field"><label htmlFor="discover-pricing">نوع قیمت‌گذاری</label><select id="discover-pricing" className="pm-input" value={filters.pricing_type} onChange={event => setFilters({ ...filters, pricing_type: event.target.value })}><option value="">همه انواع</option><option value="Fixed">مبلغ ثابت</option><option value="Hourly">نرخ ساعتی</option></select></div>
        <div className="pm-field"><label htmlFor="discover-min">حداقل مبلغ / نرخ</label><input id="discover-min" type="number" dir="ltr" className="pm-input" min="0" step="0.01" value={filters.min_budget} onChange={event => setFilters({ ...filters, min_budget: event.target.value })} /></div>
        <div className="pm-field"><label htmlFor="discover-max">حداکثر مبلغ / نرخ</label><input id="discover-max" type="number" dir="ltr" className="pm-input" min={filters.min_budget || "0"} step="0.01" value={filters.max_budget} onChange={event => setFilters({ ...filters, max_budget: event.target.value })} /></div>
        <div className="pm-field"><label htmlFor="discover-sort">مرتب‌سازی</label><select id="discover-sort" className="pm-input" value={filters.sort} onChange={event => setFilters({ ...filters, sort: event.target.value })}><option value="newest">جدیدترین</option><option value="oldest">قدیمی‌ترین</option><option value="budget_asc">کمترین مبلغ</option><option value="budget_desc">بیشترین مبلغ</option></select></div>
        <Button type="submit" className="pm-button" disabled={resource.loading}><Search aria-hidden="true" />جستجوی پروژه</Button>
        {filtered && <Button type="button" variant="outline" className="pm-button pm-button--secondary" onClick={clear}>پاک کردن فیلترها</Button>}
      </form>{categories.error && <p className="pm-muted" role="status">دسته‌بندی‌ها دریافت نشدند؛ جستجوی متنی همچنان فعال است. <button type="button" className="text-link" onClick={() => void categories.reload()}>دریافت دوباره دسته‌بندی‌ها</button></p>}{skills.error && <p className="pm-muted" role="status">مهارت‌ها دریافت نشدند. <button type="button" className="text-link" onClick={() => void skills.reload()}>تلاش دوباره</button></p>}
      {suggestions.data && search.trim() === query.search && <details className="pm-search-suggestions" open><summary>پیشنهادهای جستجو</summary><div className="pm-stack"><div><p className="pm-muted">پروژه‌ها</p><div className="pm-tags">{suggestions.data.projects.map(item => <Link className="pm-link" key={item.id} href={`/projects/${item.id}/`}>{item.title}</Link>)}</div></div><div><p className="pm-muted">مهارت‌ها و دسته‌بندی‌ها</p><div className="pm-tags">{suggestions.data.skills.map(item => <button type="button" key={`skill-${item.id}`} className="pm-tag" onClick={() => { setFilters({ ...filters, skill: String(item.id) }); setQuery({ ...filters, category, skill: String(item.id), search: "", page: 1 }); setSearch(""); }}>{item.name} · مهارت</button>)}{suggestions.data.categories.map(item => <button type="button" key={`category-${item.id}`} className="pm-tag" onClick={() => { setCategory(String(item.id)); setQuery({ ...filters, category: String(item.id), search: "", page: 1 }); setSearch(""); }}>{item.name} · دسته‌بندی</button>)}</div></div>{!suggestions.data.projects.length && !suggestions.data.skills.length && !suggestions.data.categories.length && <p className="pm-muted">پیشنهادی پیدا نشد.</p>}</div></details>}
      </div>
    <section aria-label="نتایج پروژه‌های باز" className="pm-page discover-results" aria-busy={resource.loading}>
      {resource.loading ? <LoadingState label="در حال جستجوی پروژه‌ها…" /> : resource.error ? <ErrorState error={resource.error} retry={() => void resource.reload()} /> : data && <>
        <p className="pm-muted" role="status">{numberText(data.total)} پروژه باز{query.search ? ` برای «${query.search}»` : ""} · صفحه {numberText(data.page)} از {numberText(maxPage)}</p>
        {data.results.length === 0 ? <div className="pm-panel"><EmptyState title={filtered ? "پروژه‌ای با این جستجو پیدا نشد" : "هنوز پروژه بازی در دسترس نیست"} description={filtered ? "عبارت یا فیلترها را تغییر بده تا فرصت‌های بیشتری ببینی." : "بعداً دوباره سر بزن؛ پروژه‌های منتشرشده اینجا نمایش داده می‌شوند."} action={filtered ? <Button className="pm-button pm-button--secondary" variant="outline" onClick={clear}>نمایش همه پروژه‌ها</Button> : undefined} /></div> : <div className="pm-project-grid">{data.results.map(project => <article className="pm-panel pm-project-card" key={project.id}>
          <div className="pm-card-top"><StatusBadge status={project.status} /><span className="pm-muted">{project.is_owner ? "پروژه شما" : dateText(project.created_at)}</span></div>
          <h2><Link href={`/projects/${project.id}/`}>{project.title}</Link></h2>
          <p className="pm-project-excerpt">{project.description}</p>
          {project.categories.length > 0 && <div className="pm-tags" aria-label="دسته‌بندی‌های پروژه">{project.categories.map(item => <span key={item.id} className="pm-tag" dir="auto">{item.name}</span>)}</div>}
          <div className="pm-tags" aria-label="مهارت‌های مورد نیاز">{project.skills.slice(0, 4).map(skill => <span key={skill.id} className="pm-tag" dir="auto">{skill.name}</span>)}{project.skills.length > 4 && <span className="pm-tag">{numberText(project.skills.length - 4)} مهارت دیگر</span>}</div>
          <dl className="pm-card-meta"><div><dt>{pricingLabels[project.pricing_type]}</dt><dd><bdi>{moneyText(project.budget)}</bdi>{project.pricing_type === "Hourly" && " / ساعت"}</dd></div><div><dt>مهلت تحویل</dt><dd>{dateText(project.deadline)}</dd></div></dl>
          <div className="pm-card-top"><span className="pm-muted"><bdi>{project.owner.name}</bdi></span><Link className="pm-link" href={`/projects/${project.id}/`}>بررسی پروژه<ArrowLeft size={16} aria-hidden="true" /></Link></div>
        </article>)}</div>}
        {data.total > 0 && <nav className="pm-pagination pm-panel" aria-label="صفحه‌بندی پروژه‌ها"><p>هر صفحه حداکثر {numberText(data.page_size)} پروژه</p><div className="pm-actions"><Button variant="outline" className="pm-button pm-button--secondary" disabled={data.page <= 1} onClick={() => { setQuery({ ...query, page: data.page - 1 }); document.getElementById("main-content")?.focus(); }}>قبلی</Button><Button variant="outline" className="pm-button pm-button--secondary" disabled={data.page >= maxPage} onClick={() => { setQuery({ ...query, page: data.page + 1 }); document.getElementById("main-content")?.focus(); }}>بعدی</Button></div></nav>}
      </>}
    </section>
    </section>
    <p className="pm-muted">واحد پول برای مبلغ پروژه‌ها مشخص نشده است.</p>
  </div>;
}
