import React from 'react';

export const EmptyState: React.FC<{ message: string }> = ({ message }) => {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-6">
      <div className="text-gray-900">
        <svg width="60" height="60" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M12 21a9 9 0 100-18 9 9 0 000 18z" />
          <circle cx="9" cy="10" r="1.5" fill="currentColor" />
          <circle cx="15" cy="10" r="1.5" fill="currentColor" />
          <path d="M8 16.5c.5-1 1.5-1.5 4-1.5s3.5.5 4 1.5" />
        </svg>
      </div>
      <h2 className="text-3xl font-medium text-gray-900 tracking-tight">{message}</h2>
    </div>
  );
};

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => {
  return (
    <div className="flex flex-col items-center justify-center py-20 gap-8">
      <h2 className="text-5xl font-medium text-gray-900 tracking-tight">{message}</h2>
      <button 
        onClick={onRetry}
        className="px-10 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 transition-colors"
      >
        Reintentar
      </button>
    </div>
  );
};
