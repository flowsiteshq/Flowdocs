import "./flow-brand.css";
export function FlowBrand({ inverse = false }: { inverse?: boolean }) {
  return <span className={"fd-brand" + (inverse ? " fd-brand-inverse" : "")}>
    <span className="fd-brand-symbol" aria-hidden="true"><i/><i/><i/></span><span>FlowDocs</span>
  </span>;
}
