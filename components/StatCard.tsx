import React from 'react';

interface StatCardProps {
  title: string;
  value: string | number;
}

const StatCard: React.FC<StatCardProps> = ({ title, value }) => {
  const isLongText = typeof value === 'string' && value.length > 20;

  return (
    <div className="bg-slate-800 p-6 rounded-lg shadow-lg">
      <h3 className="text-sm font-medium text-slate-400 uppercase tracking-wider">{title}</h3>
      <p
        className={`mt-1 font-semibold text-sky-400 ${isLongText ? 'text-xl break-all' : 'text-3xl'}`}
        title={typeof value === 'string' && isLongText ? value : undefined}
      >
        {value}
      </p>
    </div>
  );
};

export default StatCard;