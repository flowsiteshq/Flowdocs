import {and,asc,eq} from "drizzle-orm";
import {TRPCError} from "@trpc/server";
import {z} from "zod";
import {waiverForms,waiverPortals} from "../drizzle/schema";
import {getDb} from "./db";
import {workspaceProcedure as protectedProcedure,publicProcedure,router} from "./_core/trpc";
import {validateBrandLogo} from "./brandKit";
import {portalSlugSchema,publicPortalCards,waiverPortalSchema} from "../shared/waiverPortal";

async function database(){const db=await getDb();if(!db)throw new TRPCError({code:"SERVICE_UNAVAILABLE",message:"Workspace unavailable."});return db;}
const notFound=()=>new TRPCError({code:"NOT_FOUND",message:"Waiver portal not available."});
const conflict=(message:string)=>new TRPCError({code:"CONFLICT",message});
const selection={id:waiverForms.id,title:waiverForms.title,active:waiverForms.active,publicToken:waiverForms.publicToken,validityDays:waiverForms.validityDays,signerPolicy:waiverForms.signerPolicy};
export const waiverPortalRouter=router({
 get:protectedProcedure.query(async({ctx})=>{
  const db=await database();
  const [portal]=await db.select().from(waiverPortals).where(eq(waiverPortals.ownerId,ctx.user.id));
  return portal?{config:portal.config,revision:portal.revision}:null;
 }),
 save:protectedProcedure.input(z.object({config:waiverPortalSchema,expectedRevision:z.number().int().min(0)})).mutation(async({ctx,input})=>{
  const db=await database(),{config,expectedRevision}=input;
  for(const image of [config.logo,config.banner,...config.cards.map(c=>c.image)])if(image){try{await validateBrandLogo(image)}catch{throw new TRPCError({code:"BAD_REQUEST",message:"Images must be valid JPG or PNG files, under 500 KB and 1600 × 1600 pixels."})}}
  const owned=await db.select(selection).from(waiverForms).where(eq(waiverForms.ownerId,ctx.user.id));
  const ids=new Set(owned.map(f=>f.id));
  if(config.cards.some(c=>!ids.has(c.formId)))throw new TRPCError({code:"BAD_REQUEST",message:"Only your own forms may be added to the portal."});
  if(config.published&&!publicPortalCards(owned,config).length)throw new TRPCError({code:"BAD_REQUEST",message:"Publish and display at least one waiver before opening your portal."});
  try{
   return await db.transaction(async tx=>{
    const [old]=await tx.select().from(waiverPortals).where(eq(waiverPortals.ownerId,ctx.user.id)).for("update");
    if(!old){
     if(expectedRevision!==0)throw conflict("The portal changed. Reload before saving.");
     await tx.insert(waiverPortals).values({ownerId:ctx.user.id,slug:config.slug,config,revision:1});
     return {config,revision:1};
    }
    if(old.revision!==expectedRevision)throw conflict("The portal changed. Reload before saving.");
    if(config.slug!==old.slug)throw new TRPCError({code:"BAD_REQUEST",message:"Your portal address is permanent so existing QR codes continue to work."});
    await tx.update(waiverPortals).set({config,revision:old.revision+1}).where(eq(waiverPortals.ownerId,ctx.user.id));
    return {config,revision:old.revision+1};
   });
  }catch(e:any){
   if(e instanceof TRPCError)throw e;
   if(e?.code==="ER_DUP_ENTRY"||e?.cause?.code==="ER_DUP_ENTRY")throw conflict("That portal address is already taken. Choose a different address.");
   throw e;
  }
 }),
 publicPage:publicProcedure.input(z.object({slug:portalSlugSchema})).query(async({ctx,input})=>{
  ctx.res.setHeader("Cache-Control","no-store");
  const db=await database();
  const [portal]=await db.select().from(waiverPortals).where(eq(waiverPortals.slug,input.slug));
  if(!portal?.config.published)throw notFound();
  const forms=await db.select(selection).from(waiverForms).where(and(eq(waiverForms.ownerId,portal.ownerId),eq(waiverForms.active,true))).orderBy(asc(waiverForms.id));
  const {businessName,welcomeTitle,welcomeMessage,color,logo,banner}=portal.config;
  return {businessName,welcomeTitle,welcomeMessage,color,logo,banner,cards:publicPortalCards(forms,portal.config)};
 }),
});
