import React, { useState } from 'react';
import type { ProviderPreference } from '../types/fuel';
import { SourceLink } from './ui';

interface FooterProps {
  provider: ProviderPreference;
  onChangeProvider: (provider: ProviderPreference) => void;
  apiKeys: { gemini: string; groq: string };
  onChangeApiKey: (provider: 'gemini' | 'groq', key: string) => void;
  serverCaps: { groqConfigured: boolean; geminiConfigured: boolean };
}

export const Footer: React.FC<FooterProps> = ({ provider, onChangeProvider, apiKeys, onChangeApiKey, serverCaps }) => {
  const [keyDraft, setKeyDraft] = useState('');
  const ai = provider === 'gemini' || provider === 'groq' ? provider : null;
  const serverHasKey = ai === 'gemini' ? serverCaps.geminiConfigured : serverCaps.groqConfigured;

  return (
    <footer className="max-w-6xl mx-auto px-4 sm:px-6 py-8 grid sm:grid-cols-2 gap-x-14 gap-y-6">
      <p className="max-w-prose text-muted">
        City prices come from the{' '}
        <SourceLink href="https://doe.gov.ph">Department of Energy</SourceLink>. Your station may charge more or
        less.
      </p>

      <details className="sm:justify-self-end w-full max-w-sm">
        <summary className="min-h-11 flex items-center font-semibold underline underline-offset-4">
          Advanced: outlook by AI
        </summary>
        <div className="space-y-3 pt-2">
          <label htmlFor="outlook-source" className="block font-semibold">
            Next Tuesday outlook from
          </label>
          <select
            id="outlook-source"
            value={provider}
            onChange={(e) => onChangeProvider(e.target.value as ProviderPreference)}
            className="w-full min-h-12 px-3 text-base bg-paper border-2 border-field rounded-lg"
          >
            <option value="rss">News headlines</option>
            <option value="gemini">Gemini AI</option>
            <option value="groq">Groq AI</option>
          </select>

          {ai && apiKeys[ai] && (
            <p className="flex items-center justify-between gap-3">
              Your key is saved in this browser.
              <button type="button" onClick={() => onChangeApiKey(ai, '')} className="min-h-11 underline">
                Remove
              </button>
            </p>
          )}
          {ai && !apiKeys[ai] && (
            <form
              className="space-y-2"
              onSubmit={(e) => {
                e.preventDefault();
                onChangeApiKey(ai, keyDraft.trim());
                setKeyDraft('');
              }}
            >
              <label htmlFor="ai-key" className="block font-semibold">
                {ai === 'gemini' ? 'Gemini' : 'Groq'} API key{serverHasKey && ' (optional)'}
              </label>
              <input
                id="ai-key"
                type="password"
                autoComplete="off"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                className="w-full min-h-12 px-3 text-base bg-paper border-2 border-field rounded-lg"
              />
              <div className="flex items-center gap-5">
                <button
                  type="submit"
                  disabled={!keyDraft.trim()}
                  className="min-h-11 px-5 font-semibold bg-ink text-paper rounded-lg disabled:opacity-50"
                >
                  Save key
                </button>
                <SourceLink
                  href={ai === 'gemini' ? 'https://aistudio.google.com/apikey' : 'https://console.groq.com/keys'}
                >
                  Get a free key
                </SourceLink>
              </div>
            </form>
          )}
        </div>
      </details>
    </footer>
  );
};
