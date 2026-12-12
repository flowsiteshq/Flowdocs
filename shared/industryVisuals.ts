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
 visual("martial-arts","Martial arts schools","Illustration of a karate instructor in a white gi and black belt teaching children in a dojo","Prepare student membership agreements, parent or guardian consent and digital participation waivers for your martial arts school.","/solutions/industries/martial-arts","Student enrollment & dojo waivers"),
 visual("gymnastics","Gymnastics centers","Illustration of a coach supervising a gymnast practicing a low balance beam exercise in a colorful gym","Organize recreational class enrollment, parent acknowledgments and participation waivers for gymnastics programs.","/solutions/industries/gymnastics","Class enrollment & gymnast waivers"),
 visual("dance-studios","Dance studios","Illustration of dancers in colorful rehearsal clothing practicing choreography in a sunlit studio","Create dance class enrollment agreements, studio policies and performance or photo release forms for review.","/solutions/industries/dance-studios","Dance enrollment & recital agreements"),
 visual("cheerleading","Cheerleading gyms","Illustration of cheer athletes practicing a supervised team routine in an indoor training gym","Prepare team participation agreements, training policies and guardian consent documents for your cheer program.","/solutions/industries/cheerleading","Team enrollment & consent"),
 visual("swim-schools","Swim schools","Illustration of a swim instructor supervising beginner students wearing colorful swim caps in an indoor pool","Collect swimming lesson enrollment documents, parent or guardian acknowledgments and reviewed participation waivers.","/solutions/industries/swim-schools","Swim enrollment & guardian acknowledgments"),
 visual("summer-camps","Summer camps & youth programs","Illustration of a camp counselor supervising children in colorful casual clothes doing crafts outdoors","Organize camp registration, emergency contact details and guardian-approved participation documents before program starts.","/solutions/industries/summer-camps","Camp enrollment & activity consent"),
 visual("trampoline-parks","Trampoline parks","Illustration of guests jumping on padded trampoline lanes in a brightly colored indoor recreation park","Collect digital participation waivers before arrival or at a tablet kiosk, then find signed records by participant.","/solutions/industries/trampoline-parks","Guest waivers & birthday party agreements"),
 visual("skating-rinks","Skating rinks","Illustration of skaters in varied casual clothing and roller skates gliding across a lively indoor rink","Create reusable public waiver links, track expiration dates and organize party rental agreements.","/solutions/industries/skating-rinks","Skating waivers & party agreements"),
 visual("climbing-centers","Climbing & adventure centers","Illustration of a climber wearing athletic clothing and a harness on an indoor climbing wall","Prepare activity-specific acknowledgments and waivers, collect electronic signatures and retrieve participant records.","/solutions/industries/climbing-centers","Climbing waivers & activity acknowledgments"),
] as const;

export const activityIndustryIds = ["martial-arts","gymnastics","dance-studios","cheerleading","swim-schools","summer-camps","trampoline-parks","skating-rinks","climbing-centers","fitness-wellness"] as const;
export const isActivityIndustry=(id:string)=>activityIndustryIds.some(value=>value===id);
// Keep the homepage's compact gallery; the full directory lists every industry.
export const homepageIndustryVisuals=industryVisuals.slice(0,7);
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
