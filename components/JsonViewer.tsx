import React, { useState } from 'react';

interface JsonViewerProps {
  data: object | null;
}

const JsonViewer: React.FC<JsonViewerProps> = ({ data }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full text-left text-xl font-bold text-slate-100 mb-4 flex justify-between items-center"
        // The button is inside a div controlled by the parent, so this button is more for the expand/collapse UI
      >
        <span>Expand/Collapse Raw Data</span>
        <svg
          xmlns="http://www.w3.org/2000/svg"
          className={`h-6 w-6 transform transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>
      {isOpen && (
        <div className="bg-slate-900 p-4 rounded-lg overflow-x-auto max-h-96">
            {data ? (
                <pre className="text-sm text-slate-300">
                    <code>{JSON.stringify(data, null, 2)}</code>
                </pre>
            ) : (
                <p className="text-slate-400">No data available for the selected run.</p>
            )}
        </div>
      )}
    </div>
  );
};

export default JsonViewer;