import { eq } from "drizzle-orm";
import { PDFDocument } from "pdf-lib";
import { workspaceBrandKits } from "../drizzle/schema";
import { brandKitSchema, defaultBrandKit, type BrandKit } from "../shared/brandKit";
import { workspaceProcedure as protectedProcedure, workspaceAdminProcedure, router } from "./_core/trpc";
import { getDb } from "./db";

export async function validateBrandLogo(logo:string){
  const m=logo.match(/^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!m)throw new Error("Upload a PNG or JPG image.");
  const bytes=Buffer.from(m[2],"base64");
  if(bytes.length>512000||bytes.toString("base64")!==m[2])throw new Error("Logo must be a valid image under 500 KB.");
  // Reject oversized PNGs before decoding; JPG is embedded without rasterization.
  if(m[1]==="png"&&(bytes.length<24||bytes.readUInt32BE(16)>1600||bytes.readUInt32BE(20)>1600))throw new Error("Logo dimensions exceed 1600 × 1600.");
  try{
    const pdf=await PDFDocument.create();
    const image=m[1]==="png"?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);
    if(image.width<1||image.height<1||image.width>1600||image.height>1600)throw new Error("Invalid dimensions");
  }catch{throw new Error("Upload a valid PNG or JPG no larger than 1600 × 1600 pixels.")}
}
export async function getBrandKit(userId:number):Promise<BrandKit>{
  const db=await getDb();if(!db)throw new Error("Workspace unavailable");
  const [row]=await db.select().from(workspaceBrandKits).where(eq(workspaceBrandKits.userId,userId)).limit(1);
  if(!row)return {...defaultBrandKit};
  const {userId:_owner,updatedAt:_time,...kit}=row;
  return brandKitSchema.parse(kit);
}
export const brandKitRouter=router({
  get:protectedProcedure.query(({ctx})=>getBrandKit(ctx.user.id)),
  save:workspaceAdminProcedure.input(brandKitSchema).mutation(async({ctx,input})=>{
    if(input.logo)await validateBrandLogo(input.logo);
    const db=await getDb();if(!db)throw new Error("Workspace unavailable");
    await db.insert(workspaceBrandKits).values({userId:ctx.user.id,...input}).onDuplicateKeyUpdate({set:input});
    return input;
  }),
});
