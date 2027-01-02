import React from 'react';

export const Header: React.FC = () => (
  <header className="on-sign bg-sign text-tar">
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-3 flex items-center justify-between gap-4">
      <a href="/" className="min-h-11 inline-flex items-center text-lg font-extrabold">
        FuelPricePH
      </a>
      <nav aria-label="Sections" className="flex gap-4 sm:gap-6 font-semibold">
        <a href="#news" className="min-h-11 inline-flex items-center underline-offset-4 hover:underline">
          News
        </a>
        <a href="#budget" className="min-h-11 inline-flex items-center underline-offset-4 hover:underline">
          Budget
        </a>
      </nav>
    </div>
  </header>
);
