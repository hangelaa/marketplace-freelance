"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { PencilLine, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { marketplace, MarketplaceError, errorMessage } from "@/lib/api/marketplace";
import type { CatalogItem, Profile, ProfilePayload, PublicProfile, Results } from "@/types/marketplace";
import { useResource, useUnsavedChanges } from "./hooks";
import { ErrorState, FieldError, LoadingState, PageHeading } from "./primitives";
import { ProfileShowcase } from "./profile-showcase";
import { ReputationSummary } from "./reputation";
import styles from "./project-form.module.css";

export function ProfileView({ userId }: { userId?: number }) {
  const resource = useResource<PublicProfile & { email?: string }>(userId ? `users/${userId}/` : "profile/");
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<Profile | null>(null);
  const [notice, setNotice] = useState("");
  const profile = saved ?? resource.data;
  if (resource.error) return <ErrorState error={resource.error.status === 404 ? { status: 404, message: "کاربر یافت نشد." } : resource.error} retry={() => void resource.reload()} />;
  if (!profile) return <LoadingState label="در حال دریافت پروفایل…" />;
  if (editing && typeof profile.email === "string") return <ProfileEditor profile={{ ...profile, email: profile.email }} onCancel={() => setEditing(false)} onSaved={next => { setSaved(next); setEditing(false); setNotice("پروفایل ذخیره شد."); }} />;
  const name = `${profile.first_name} ${profile.last_name}`.trim();
  return <div className="pm-page">
    <PageHeading eyebrow="هویت و سابقه همکاری" title={userId ? name : "پروفایل من"} description={userId ? "مهارت‌ها و تجربه همکاری در پیوند" : "اطلاعاتی که همکارانت در پیوند می‌بینند."} action={!userId ? <Button className="pm-button" onClick={() => setEditing(true)}><PencilLine aria-hidden="true" />ویرایش پروفایل</Button> : undefined} />
    {notice && <p role="status" className="pm-feedback pm-feedback--success">{notice}</p>}
    <section className="pm-panel"><div className="pm-panel-header"><div><h2><UserRound size={24} aria-hidden="true" /><bdi>{name}</bdi></h2><p className="pm-muted" dir="auto">{profile.professional_title || "عنوان حرفه‌ای ثبت نشده است."}</p></div><span className="pm-tag" dir="auto">{profile.location || "محل ثبت نشده"}</span></div>
      <div className="pm-panel-body pm-stack">
        {typeof profile.email === "string" && <div className="pm-field"><span className="pm-muted">ایمیل (فقط برای شما)</span><bdi dir="ltr">{profile.email}</bdi></div>}
        <div><h3 className="pm-section-title">معرفی کوتاه</h3><p className="pm-text" dir="auto">{profile.bio || "معرفی‌ای ثبت نشده است."}</p></div>
        <div><h3 className="pm-section-title">مهارت‌ها</h3><div className="pm-tags">{profile.skills.length ? profile.skills.map(skill => <span className="pm-tag" key={skill.id} dir="auto">{skill.name}</span>) : <p className="pm-muted">مهارتی ثبت نشده است.</p>}</div></div>
      </div>
    </section>
    <ProfileShowcase portfolio={profile.portfolio ?? []} certificates={profile.certificates ?? []} editable={!userId} onChanged={() => { setSaved(null); void resource.reload(); }} />
    {profile.rating && <ReputationSummary profile={profile} />}
  </div>;
}

function ProfileEditor({ profile, onCancel, onSaved }: { profile: Profile; onCancel: () => void; onSaved: (profile: Profile) => void }) {
  const router = useRouter();
  const skills = useResource<Results<CatalogItem>>("skills/");
  const [initial] = useState<ProfilePayload>(() => ({ first_name: profile.first_name, last_name: profile.last_name, professional_title: profile.professional_title || "", bio: profile.bio || "", location: profile.location || "", skill_ids: profile.skills.map(item => item.id) }));
  const [values, setValues] = useState(initial);
  const [search, setSearch] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  useUnsavedChanges(dirty && !pending);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current || !skills.data || skills.error) return;
    busy.current = true; setPending(true); setError(""); setFields({});
    try {
      const next = await marketplace<Profile>("profile/", { method: "PUT", body: JSON.stringify({ ...values, first_name: values.first_name.trim(), last_name: values.last_name.trim(), professional_title: values.professional_title.trim(), bio: values.bio.trim(), location: values.location.trim() }) });
      onSaved(next); router.refresh();
    } catch (reason) {
      if (reason instanceof MarketplaceError) setFields(reason.fields);
      setError(errorMessage(reason));
    } finally { busy.current = false; setPending(false); }
  }
  return <div className="pm-page"><PageHeading eyebrow="حساب کاربری" title="ویرایش پروفایل" description="نام و نام خانوادگی الزامی است. ایمیل ورود قابل تغییر نیست." />
    {error && <p role="alert" className="pm-feedback pm-feedback--error">{error}</p>}
    <form className="pm-panel" onSubmit={save} aria-busy={pending}><fieldset className={`pm-panel-body ${styles.fields}`} disabled={pending}><section aria-label="اطلاعات پروفایل">
      <div className="pm-grid">{([['first_name', 'نام', 100], ['last_name', 'نام خانوادگی', 100], ['professional_title', 'عنوان حرفه‌ای', 150], ['location', 'محل', 150]] as const).map(([field, label, max]) => <div className="pm-field" key={field}><label htmlFor={`profile-${field}`}>{label}{field === "first_name" || field === "last_name" ? " *" : ""}</label><input id={`profile-${field}`} className="pm-input" dir="auto" maxLength={max} required={field === "first_name" || field === "last_name"} value={values[field]} onChange={event => setValues({ ...values, [field]: event.target.value })} aria-invalid={!!fields[field]} aria-describedby={`profile-${field}-error`} /><FieldError id={`profile-${field}-error`}>{fields[field]}</FieldError></div>)}</div>
      <div className="pm-field"><label htmlFor="profile-email">ایمیل</label><input id="profile-email" className="pm-input" dir="ltr" value={profile.email} readOnly /></div>
      <div className="pm-field"><label htmlFor="profile-bio">معرفی کوتاه</label><textarea id="profile-bio" className="pm-input" dir="auto" maxLength={2000} value={values.bio} onChange={event => setValues({ ...values, bio: event.target.value })} aria-invalid={!!fields.bio} aria-describedby="profile-bio-error" /><FieldError id="profile-bio-error">{fields.bio}</FieldError></div>
      <fieldset className={`pm-field ${styles.catalog}`}><legend>مهارت‌ها</legend><input className="pm-input" type="search" aria-label="جستجوی مهارت‌ها" value={search} onChange={event => setSearch(event.target.value)} />
        {skills.loading && <LoadingState />}{skills.error && <ErrorState error={skills.error} retry={() => void skills.reload()} />}
        <div className={styles.options}>{skills.data?.results.filter(item => item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map(item => <label className={styles.option} key={item.id}><input type="checkbox" checked={values.skill_ids.includes(item.id)} onChange={event => setValues({ ...values, skill_ids: event.target.checked ? [...values.skill_ids, item.id] : values.skill_ids.filter(id => id !== item.id) })} /><span dir="auto">{item.name}</span></label>)}</div><FieldError id="profile-skills-error">{fields.skill_ids}</FieldError>
      </fieldset>
      <div className="pm-actions"><Button className="pm-button" type="submit" disabled={pending || !skills.data || !!skills.error}>{pending ? "در حال ذخیره…" : "ذخیره پروفایل"}</Button><Button className="pm-button pm-button--secondary" variant="outline" type="button" onClick={() => { if (!dirty || window.confirm("تغییرات ذخیره نشده‌اند. انصراف می‌دهید؟")) onCancel(); }}>انصراف</Button></div>
    </section></fieldset></form>
  </div>;
}
