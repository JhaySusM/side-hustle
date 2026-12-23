import Link from "next/link";

export default function StatCard({ label, value, delta, deltaClass = "", icon, className = "", valueStyle, deltaStyle, href }) {
  const content = (
    <>
      <div className="label">{label}</div>
      <div className="val" style={valueStyle}>{value}</div>
      {delta ? (
        <div className={`delta ${deltaClass}`.trim()} style={deltaStyle}>
          {delta}
        </div>
      ) : null}
      {icon ? <div className="ic-bg">{icon}</div> : null}
    </>
  );
  const classes = `stat dashboard-stat ${className}`.trim();

  if (href) {
    return (
      <Link href={href} className={classes} style={{ display: "block", color: "inherit", textDecoration: "none", cursor: "pointer" }}>
        {content}
      </Link>
    );
  }

  return <div className={classes}>{content}</div>;
}
