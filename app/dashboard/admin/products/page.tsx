"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Eye, Share2, ShoppingCart, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useShakhLanguage } from "@/lib/i18n";
type Product={id:string;merchant_id:string|null;is_shakh_store:boolean;cost_price_iqd:number|null;title:string;description:string|null;price_iqd:number;merchant_commission_per_unit_iqd:number;referral_commission_iqd:number;category_key:string;image_path:string|null;is_available:boolean;approval_status:string;rejection_reason:string|null;created_at:string;views_count:number};
type Merchant={id:string;business_name:string;address:string|null};
export default function AdminMerchantPostsPage(){
 const { t, direction, locale } = useShakhLanguage();
 const statusText=(status:string)=>t(`adminProducts.${status}`);
 const categoryText=(key:string)=>{const translated=t(`shop.cat.${key}`);return translated===`shop.cat.${key}`?key:translated;};
 const [products,setProducts]=useState<Product[]>([]);const [shareCounts,setShareCounts]=useState<Record<string,number>>({});const [merchants,setMerchants]=useState<Record<string,string>>({});const [merchantAddresses,setMerchantAddresses]=useState<Record<string,string|null>>({});const [loading,setLoading]=useState(true);const [saving,setSaving]=useState<string|null>(null);const [error,setError]=useState("");const [search,setSearch]=useState("");const [filter,setFilter]=useState("all");const [commissionDrafts,setCommissionDrafts]=useState<Record<string,string>>({});const [referralDrafts,setReferralDrafts]=useState<Record<string,string>>({});
 async function load(){const s=createClient();const {data:{user}}=await s.auth.getUser();if(!user){location.href="/login";return;}const {data:profile}=await s.from("profiles").select("role").eq("id",user.id).single();if(profile?.role!=="super_admin"){location.href="/dashboard";return;}const {data,error:productError}=await s.from("products").select("id,merchant_id,is_shakh_store,cost_price_iqd,title,description,price_iqd,merchant_commission_per_unit_iqd,referral_commission_iqd,category_key,image_path,is_available,approval_status,rejection_reason,created_at,views_count").order("created_at",{ascending:false});if(productError)throw productError;const rows=(data||[]) as Product[];const ids=[...new Set(rows.map(x=>x.merchant_id).filter((x):x is string=>!!x))];const {data:ms,error:merchantError}=ids.length?await s.from("merchant_profiles").select("id,business_name,address").in("id",ids):{data:[],error:null};if(merchantError)throw merchantError;setProducts(rows);setCommissionDrafts(Object.fromEntries(rows.map(x=>[x.id,String(x.merchant_commission_per_unit_iqd||0)])));setReferralDrafts(Object.fromEntries(rows.map(x=>[x.id,String(x.referral_commission_iqd??0)])));setMerchants(Object.fromEntries(((ms||[]) as Merchant[]).map(x=>[x.id,x.business_name])));setMerchantAddresses(Object.fromEntries(((ms||[]) as Merchant[]).map(x=>[x.id,x.address])));setLoading(false);}
 useEffect(()=>{void load().catch(e=>{setError(e instanceof Error?e.message:t("adminProducts.loadError"));setLoading(false);});},[t]);
 async function saveCommission(p:Product){const amount=Math.floor(Number(commissionDrafts[p.id]||0));if(!Number.isSafeInteger(amount)||amount<0){setError(t("adminProducts.commissionInvalid"));return;}setSaving(p.id);setError("");const {error}=await createClient().rpc("admin_set_product_commission",{p_product_id:p.id,p_amount_iqd:amount});if(error)setError(error.message);else{setProducts(old=>old.map(x=>x.id===p.id?{...x,merchant_commission_per_unit_iqd:amount}:x));setError(t("adminProducts.commissionSaved"));}setSaving(null);}
 async function saveReferralReward(p:Product){
  const amount=Math.floor(Number(referralDrafts[p.id]??0));
  if(!Number.isSafeInteger(amount)||amount<0){setError(t("adminProducts.rewardInvalid"));return;}
  setSaving(p.id);setError("");
  const {error}=await createClient().rpc("admin_set_product_referral_reward",{p_product_id:p.id,p_reward_iqd:amount});
  if(error)setError(error.message);
  else{setProducts(old=>old.map(x=>x.id===p.id?{...x,referral_commission_iqd:amount}:x));setError(amount===0?t("adminProducts.rewardZero"):t("adminProducts.rewardSaved"));}
  setSaving(null);
 }
 async function review(p:Product,approve:boolean){const reason=approve?null:window.prompt(t("adminProducts.rejectReason")) ;if(!approve&&reason===null)return;setSaving(p.id);setError("");const {error}=await createClient().rpc("admin_review_product",{p_product_id:p.id,p_approve:approve,...(reason!==null?{p_rejection_reason:reason}:{})});if(error)setError(error.message);else await load();setSaving(null);}
 async function permanentlyDelete(p:Product){
  const deleteWord=t("adminProducts.deleteWord");
  const typed=window.prompt(t("adminProducts.deletePrompt1")+p.title+t("adminProducts.deletePrompt2"));
  if(typed?.trim()!==deleteWord)return;
  setSaving(p.id);setError("");
  const s=createClient();
  try{
    const {data,error:deleteError}=await s.from("products").delete().eq("id",p.id).select("id").maybeSingle();
    if(deleteError)throw deleteError;
    if(!data)throw new Error(t("adminProducts.deleteFailed"));
    setProducts(old=>old.filter(x=>x.id!==p.id));
    setCommissionDrafts(old=>{const next={...old};delete next[p.id];return next;});
    setReferralDrafts(old=>{const next={...old};delete next[p.id];return next;});
    if(p.image_path){
      const {error:imageError}=await s.storage.from("product-images").remove([p.image_path]);
      if(imageError){
        setError(t("adminProducts.imageDeleteWarning")+imageError.message);
        return;
      }
    }
    setError(t("adminProducts.deleted"));
  }catch(e){
    setError(e instanceof Error?e.message:t("adminProducts.deleteError"));
  }finally{
    setSaving(null);
  }
 }
 async function shareProduct(p:Product){
  const url=new URL("/shop",window.location.origin);
  url.searchParams.set("product",p.id);
  const shareUrl=url.toString();
  try{
   if(typeof navigator.share==="function"){
    try{
     await navigator.share({title:p.title+" | SHAKH",text:p.title+t("adminProducts.shareText"),url:shareUrl});
     setShareCounts(old=>({...old,[p.id]:(old[p.id]||0)+1}));
     return;
    }
    catch(error){if(error instanceof DOMException&&error.name==="AbortError")return;}
   }
   if(navigator.clipboard?.writeText){
    await navigator.clipboard.writeText(shareUrl);
    setShareCounts(old=>({...old,[p.id]:(old[p.id]||0)+1}));
    setError(t("adminProducts.linkCopied"));
    return;
   }
   setError(t("adminProducts.postLink")+shareUrl);
  }catch{setError(t("adminProducts.shareError"));}
 }
 const filtered=products.filter(p=>(filter==="all"||p.approval_status===filter)&&(p.title+" "+(p.description||"")+" "+(p.is_shakh_store?"SHAKH STORE ":"")+(merchants[p.merchant_id||""]||"")+" "+categoryText(p.category_key)).toLowerCase().includes(search.toLowerCase()));
 const counts={pending:products.filter(p=>p.approval_status==="pending").length,approved:products.filter(p=>p.approval_status==="approved").length,rejected:products.filter(p=>p.approval_status==="rejected").length};
 return <main dir={direction} className="shakh-route-admin-products min-h-screen px-4 py-8"><div className="mx-auto max-w-6xl"><Link href="/dashboard/admin" className="font-bold text-shakh-blue">← {t("adminProducts.back")}</Link><header className="mt-6"><h1 className="text-3xl font-black">{t("adminProducts.title")}</h1><p className="mt-2 text-sm text-slate-500">{t("adminProducts.subtitle")}</p></header>
 {error&&<p className="mt-4 rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
 <div className="mt-5 grid gap-3 sm:grid-cols-3"><div className="rounded-xl bg-amber-50 p-4"><b className="text-2xl">{counts.pending}</b><p className="text-sm">{t("adminProducts.pending")}</p></div><div className="rounded-xl bg-green-50 p-4"><b className="text-2xl">{counts.approved}</b><p className="text-sm">{t("adminProducts.approved")}</p></div><div className="rounded-xl bg-red-50 p-4"><b className="text-2xl">{counts.rejected}</b><p className="text-sm">{t("adminProducts.rejected")}</p></div></div>
 <div className="mt-5 flex flex-wrap gap-2">{[["pending",t("adminProducts.pending")],["approved",t("adminProducts.approved")],["rejected",t("adminProducts.rejected")],["all",t("adminProducts.all")]].map(([v,l])=><button key={v} onClick={()=>setFilter(v)} className={"rounded-full px-4 py-2 text-sm font-bold "+(filter===v?"bg-shakh-blue text-white":"bg-white text-slate-600")}>{l}</button>)}</div>
 <input value={search} onChange={e=>setSearch(e.target.value)} placeholder={t("adminProducts.search")} className="mt-4 w-full max-w-md rounded-xl border bg-white p-3"/>
 {loading?<p className="mt-6 text-slate-500">{t("adminProducts.loading")}</p>:filtered.length===0?<div className="mt-5 rounded-2xl bg-white p-8 text-center text-slate-500">{t("adminProducts.empty")}</div>:<div className="shakh-admin-post-grid mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map(p=>{const img=p.image_path?createClient().storage.from("product-images").getPublicUrl(p.image_path).data.publicUrl:null;return <article key={p.id} className="shakh-admin-post-card overflow-hidden rounded-2xl bg-white shadow-soft"><div className="shakh-admin-post-image">{img?<img src={img} alt={p.title} loading="lazy"/>:<div className="grid h-full w-full place-items-center text-slate-400">{t("adminProducts.noImage")}</div>}<div className="shakh-admin-post-toolbar" dir="ltr"><Link href={`/shop?product=${encodeURIComponent(p.id)}`} className="shakh-admin-post-toolbar-control is-preview" title={t("adminProducts.preview")} aria-label={t("adminProducts.preview")}><ShoppingCart size={17}/></Link><button type="button" onClick={()=>void shareProduct(p)} className="shakh-admin-post-toolbar-control" title={t("adminProducts.shareCount")} aria-label={`${t("adminProducts.shareAria")} ${p.title}; ${t("adminProducts.shareCount")}: ${Number(shareCounts[p.id]||0)}`}><Share2 size={15}/><span>{Number(shareCounts[p.id]||0).toLocaleString("en-US")}</span></button><span className="shakh-admin-post-toolbar-control is-views" aria-label={`${Number(p.views_count||0).toLocaleString("en-US")} ${t("adminProducts.views")}`}><Eye size={15}/><span>{Number(p.views_count||0).toLocaleString("en-US")}</span></span></div></div><div className="shakh-admin-post-body p-4"><div className="flex items-start justify-between gap-2"><h2 className="font-black">{p.title}</h2><span className={"shrink-0 rounded-full px-2 py-1 text-xs font-bold "+(p.approval_status==="approved"?"bg-green-50 text-green-700":p.approval_status==="rejected"?"bg-red-50 text-red-700":"bg-amber-50 text-amber-800")}>{statusText(p.approval_status)}</span></div><p className="mt-1 text-xs text-slate-500">{t("adminProducts.store")} {p.is_shakh_store?t("adminProducts.shakhStore"):merchants[p.merchant_id||""]||t("adminProducts.unknownStore")}</p>{p.merchant_id&&merchantAddresses[p.merchant_id]?.trim()&&<p className="mt-1 text-xs text-slate-500">{t("adminProducts.storeLocation")} {merchantAddresses[p.merchant_id]}</p>}{p.is_shakh_store&&p.cost_price_iqd!==null&&<p className="mt-1 text-xs font-semibold text-slate-500">{t("adminProducts.cost")} {Number(p.cost_price_iqd).toLocaleString("en-US")} د.ع</p>}<b className="mt-3 block text-lg text-shakh-orange">{Number(p.price_iqd).toLocaleString("en-US")} د.ع</b>{p.description&&<p className="mt-2 line-clamp-3 text-sm text-slate-500">{p.description}</p>}<div className="mt-3 rounded-xl border border-purple-100 bg-purple-50 p-3">
<p className="text-xs font-black text-purple-900">{p.referral_commission_iqd>0?(`${t("adminProducts.rewardPerUnit")} ${Number(p.referral_commission_iqd).toLocaleString("en-US")} د.ع`):t("adminProducts.noReward")}</p>
<label className="mt-2 block text-xs font-bold text-purple-900">{t("adminProducts.rewardSetting")}
<input type="number" min="0" step="1" value={referralDrafts[p.id]??"0"} onChange={e=>setReferralDrafts(old=>({...old,[p.id]:e.target.value}))} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm text-slate-900"/>
</label>
<button disabled={saving===p.id} onClick={()=>void saveReferralReward(p)} className="mt-2 w-full rounded-lg border border-purple-300 bg-white px-3 py-2 text-sm font-bold text-purple-800 disabled:opacity-50">{t("adminProducts.saveReward")}</button>
</div>{!p.is_shakh_store&&(<div className="mt-2 rounded-xl bg-orange-50 p-3"><label className="block text-xs font-bold text-orange-900">{t("adminProducts.storeCommission")}<input type="number" min="0" step="1" value={commissionDrafts[p.id]??"0"} onChange={e=>setCommissionDrafts(old=>({...old,[p.id]:e.target.value}))} className="mt-1 w-full rounded-lg border bg-white p-2 text-sm text-slate-900"/></label><button disabled={saving===p.id} onClick={()=>void saveCommission(p)} className="mt-2 w-full rounded-lg bg-shakh-blue px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{t("adminProducts.saveCommission")}</button></div>)}{p.rejection_reason&&<p className="mt-2 rounded-lg bg-red-50 p-2 text-xs text-red-700">{t("adminProducts.rejectionReason")} {p.rejection_reason}</p>}<p className="mt-3 text-[11px] text-slate-400">{t("adminProducts.postDate")} {new Date(p.created_at).toLocaleDateString(locale==="ckb"?"ckb-IQ":locale==="ar"?"ar-IQ":"en-US")}</p></div><div className="flex flex-wrap gap-2 border-t p-3"><button disabled={saving===p.id} onClick={()=>void permanentlyDelete(p)} className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Trash2 size={15}/> {t("adminProducts.delete")}</button>{p.approval_status==="approved"?<button disabled={saving===p.id} onClick={()=>void review(p,false)} className="flex-1 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50">{t("adminProducts.rejectPost")}</button>:p.approval_status==="rejected"?<button disabled={saving===p.id} onClick={()=>void review(p,true)} className="flex-1 rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{t("adminProducts.reapprove")}</button>:<><button disabled={saving===p.id} onClick={()=>void review(p,true)} className="flex-1 rounded-lg bg-green-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{t("adminProducts.approve")}</button><button disabled={saving===p.id} onClick={()=>void review(p,false)} className="flex-1 rounded-lg bg-red-50 px-3 py-2 text-sm font-bold text-red-700 disabled:opacity-50">{t("adminProducts.reject")}</button></>}</div></article>;})}</div>}
 </div></main>;
}
