import React from 'react';
import { SourceLink } from './ui';

export const Footer: React.FC = () => (
  <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 text-muted">
    <p className="max-w-prose">
      Independent project, not a government website. Your station may charge more or less.{' '}
      <SourceLink href="https://github.com/iantolentino/fuelpriceph">Code on GitHub</SourceLink>
    </p>
  </footer>
);
