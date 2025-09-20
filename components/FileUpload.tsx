import React from 'react';

interface DirectorySelectorProps {
  onDirectorySelect: (files: FileList | null) => void;
  error: string | null;
  isLoading: boolean;
}

const DirectorySelector: React.FC<DirectorySelectorProps> = ({ onDirectorySelect, error, isLoading }) => {
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onDirectorySelect(event.target.files);
    // Reset the input value to allow selecting the same directory again
    event.target.value = '';
  };

  return (
    <div className="w-full max-w-2xl mx-auto mt-10 text-center">
      <div className="flex flex-col items-center justify-center w-full p-8 bg-slate-800 border-2 border-dashed border-slate-600 rounded-md">
        <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 text-slate-500 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
        </svg>
        <p className="font-medium text-slate-300 mb-4">
          Select the root directory containing your <span className="text-sky-400">checkpoint-*</span> folders.
        </p>
        <label
          htmlFor="directory-upload"
          className="bg-sky-600 hover:bg-sky-700 disabled:bg-sky-800 disabled:cursor-not-allowed text-white font-bold py-3 px-6 rounded-lg transition-colors duration-200 flex items-center justify-center gap-2 cursor-pointer"
        >
          {isLoading ? (
            <>
              <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              Scanning...
            </>
          ) : (
            'Select Directory'
          )}
        </label>
        <input
          id="directory-upload"
          type="file"
          // @ts-ignore - Non-standard properties for directory selection
          webkitdirectory=""
          directory=""
          multiple
          className="hidden"
          onChange={handleFileChange}
          disabled={isLoading}
        />
      </div>
      {error && (
        <div className="mt-4 p-4 text-center text-red-300 bg-red-900/50 border border-red-500 rounded-md">
          <p className="font-semibold">Failed to Load Directory</p>
          <p className="text-sm">{error}</p>
        </div>
      )}
    </div>
  );
};

export default DirectorySelector;