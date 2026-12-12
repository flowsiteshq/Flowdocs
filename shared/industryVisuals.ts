/** Original illustrative industry photography. Never imply these are clients or testimonials. */
export type IndustryVisual = { id:string; title:string; image:string; alt:string; description:string; href:string; useCase:string };
const visual=(id:string,title:string,alt:string,description:string,href:string,useCase:string):IndustryVisual=>({id,title,image:"/industry-images/"+id+"-v2.webp",alt,description,href,useCase});
export const industryVisuals = [
 visual("fitness-wellness","Fitness & wellness","Illustration of an athletic trainer in a teal performance top coaching an older client wearing coral activewear in a fitness studio","Prepare membership enrollments, personal training agreements and studio policies. Give new clients a clear, professional signing experience.","/solutions/industries/fitness-wellness","Membership enrollment & training agreements"),
 visual("financial-services","Financial services","Illustration of a financial analyst wearing a navy suit and burgundy tie studying portfolio charts in a high-rise office","Keep routine client agreements, administrative documents and approval records organized.","/solutions/industries/financial-services","Client agreements & administrative records"),
 visual("real-estate","Real estate","Illustration of a casually dressed couple receiving a house key from a realtor on a home’s front porch","Make approved property-related agreements and acknowledgments easier to prepare and review.","/solutions/industries/real-estate","Property documents & acknowledgments"),
 visual("insurance","Insurance","Illustration of an insurance advisor in a rust cardigan inspecting storm damage with a homeowner outside a house","Prepare approved administrative documents and track the completion of routine signature requests.","/solutions/industries/insurance","Routine acknowledgments & agreements"),
 visual("professional-services","Professional services","Illustration of architects in relaxed clothing collaborating on drawings and an architectural model in a studio","Structure service agreements, proposals and statements of work with a clear handoff to signing.","/solutions/industries/professional-services","Proposals & service agreements"),
 visual("small-business","Small businesses","Illustration of a café entrepreneur in a canvas apron reviewing an order beside an espresso machine","Bring everyday customer agreements and reusable templates into one workspace.","/solutions/small-business","Customer agreements & reusable templates"),
 visual("public-sector","Public sector & administration","Illustration of a public library clerk in a lavender blouse helping a visitor complete a form","Explore routine administrative workflows subject to your organization's approved policies.","/solutions/industries/government","Administrative forms & document review"),
] as const;

export const getIndustryVisual=(id:string)=>industryVisuals.find(v=>v.id===id);
export function marketingVisual(path:string,group:string):IndustryVisual|undefined{
  if(path.startsWith("/tools/")||path==="/accessibility"||group==="Support")return undefined;
  const direct=industryVisuals.find(v=>path===v.href);
  if(direct)return direct;
  if(path.includes("fitness-wellness")||path.includes("membership"))return getIndustryVisual("fitness-wellness");
  if(path.includes("real-estate"))return getIndustryVisual("real-estate");
  if(path.includes("insurance"))return getIndustryVisual("insurance");
  if(path.includes("financial")||path.includes("verification"))return getIndustryVisual("financial-services");
  if(path.includes("government")||path.includes("intake")||path.includes("web-forms"))return getIndustryVisual("public-sector");
  if(path.includes("small-business")||path.includes("individuals")||path.includes("signature-studio")||path.includes("flowdocs-pay")||path.includes("offers")||path.includes("sample-agreement"))return getIndustryVisual("small-business");
  if(path.includes("customer-experience")||path.includes("sales"))return getIndustryVisual("professional-services");
  if(["Solutions","Products","Pricing","Industries","Business size","Developers","Partners","Resources","Company"].includes(group))return getIndustryVisual("professional-services");
  return undefined;
}
export function editorialVisual(category:string,links:[string,string][]):IndustryVisual{
  const key=category.toLowerCase();
  if(key.includes("fitness")||key.includes("wellness"))return getIndustryVisual("fitness-wellness")!;
  if(key.includes("financial"))return getIndustryVisual("financial-services")!;
  if(key.includes("insurance"))return getIndustryVisual("insurance")!;
  if(key.includes("real estate"))return getIndustryVisual("real-estate")!;
  if(key.includes("small business")||key.includes("signature design")||key.includes("branding"))return getIndustryVisual("small-business")!;
  if(key.includes("people operations")||key.includes("security"))return getIndustryVisual("public-sector")!;
  return links.map(([,p])=>industryVisuals.find(v=>p===v.href)).find(Boolean)??getIndustryVisual("professional-services")!;
}
