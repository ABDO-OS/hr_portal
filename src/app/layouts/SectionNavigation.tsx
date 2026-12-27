import { Link, useMatch } from "react-router";
import { areaTitles, type Area, type Section } from "@/app/router/navigation";

type SectionNavigationProps = {
  area: Area;
  sections: readonly Section[];
  placement: "header" | "bottom" | "vertical";
  onNavigate?: () => void;
};

function SectionLink({ area, section, onNavigate }: {
  area: Area;
  section: Section;
  onNavigate?: () => void;
}) {
  const { path, label, icon: Icon } = section;
  const to = path ? `/${area}/${path}` : `/${area}`;
  const match = useMatch({ path: to, end: !path });
  const isCurrentPage = useMatch({ path: to, end: true });

  return (
    <Link
      className="nav-link"
      to={to}
      data-active={Boolean(match)}
      aria-current={isCurrentPage ? "page" : undefined}
      onClick={onNavigate}
    >
      <Icon className="nav-icon" aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}

export function SectionNavigation({ area, sections, placement, onNavigate }: SectionNavigationProps) {
  return (
    <nav aria-label={`التنقل في ${areaTitles[area]}`} className="section-navigation" data-placement={placement}>
      <ul className="nav-list">
        {sections.map((section) => (
          <li key={section.path}>
            <SectionLink area={area} section={section} onNavigate={onNavigate} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
