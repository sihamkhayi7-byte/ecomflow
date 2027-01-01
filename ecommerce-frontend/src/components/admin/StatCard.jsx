import { Link } from 'react-router-dom';

const StatCard = ({ title, value, meta, icon: Icon, tone = 'primary', to }) => {
  const content = (
    <>
      <div style={{ minWidth: 0 }}>
        <div className="ef-stat-label">{title}</div>
        <div className="ef-stat-value">{value}</div>
        {meta && <div className="ef-stat-meta">{meta}</div>}
      </div>
      {Icon && (
        <div className={`ef-stat-icon ${tone}`}>
          <Icon size={20} />
        </div>
      )}
    </>
  );

  return to ? (
    <Link className="ef-stat-card" to={to}>{content}</Link>
  ) : (
    <div className="ef-stat-card">{content}</div>
  );
};

export default StatCard;
