import { defineConfig } from '@pandacss/dev'

export default defineConfig({
  // Files to exclude
  exclude: [],
  // Where to look for your css declarations
  include: ['./app/**/*.{js,jsx,ts,tsx}'],

  // Generate JS utilities for React
  jsxFramework: 'react',

  // The output directory for your css system
  outdir: 'styled-system',

  // Disable preflight - we have our own base styles in globals.css
  preflight: false,

  // Use template literal syntax for familiar CSS-in-JS authoring
  syntax: 'template-literal',

  // SilkCircuit CSS variables remain the source of design tokens.
  theme: {
    extend: {
      keyframes: {
        silkBorderGlow: {
          '0%, 100%': {
            opacity: '0.5',
          },
          '50%': {
            opacity: '0.8',
          },
        },
        silkCardBorderFlow: {
          '0%, 100%': {
            backgroundPosition: '0% 50%',
          },
          '50%': {
            backgroundPosition: '100% 50%',
          },
        },
        silkCardGlow: {
          '0%, 100%': { boxShadow: 'var(--glow-purple)' },
          '33%': { boxShadow: 'var(--glow-cyan)' },
          '66%': { boxShadow: 'var(--glow-pink)' },
        },
        silkGradientShift: {
          '0%, 100%': {
            backgroundPosition: '0% 50%',
          },
          '50%': {
            backgroundPosition: '100% 50%',
          },
        },
        silkHeroScrollWheel: {
          '0%': {
            opacity: '1',
            transform: 'translateX(-50%) translateY(0)',
          },
          '100%': {
            opacity: '0',
            transform: 'translateX(-50%) translateY(10px)',
          },
        },
        silkLogoAnimateGradient: {
          '0%': {
            backgroundPosition: '0% 50%',
          },
          '50%': {
            backgroundPosition: '100% 50%',
          },
          '100%': {
            backgroundPosition: '0% 50%',
          },
        },
        silkLogoGlitchText: {
          '0%, 100%': {
            textShadow: '0 0 2px rgba(0, 255, 240, 0.8), -1px 0 rgba(255, 0, 255, 0.5), 1px 0 rgba(0, 255, 240, 0.5)',
          },
          '25%': {
            textShadow:
              '0 0 2px rgba(162, 89, 255, 0.8), -2px 0 rgba(0, 255, 240, 0.5), 2px 0 rgba(255, 117, 216, 0.5)',
          },
          '50%': {
            textShadow:
              '0 0 2px rgba(255, 117, 216, 0.8), -1px 0 rgba(162, 89, 255, 0.5), 1px 0 rgba(0, 255, 240, 0.5)',
          },
          '75%': {
            textShadow:
              '0 0 2px rgba(0, 255, 240, 0.8), -2px 0 rgba(255, 117, 216, 0.5), 1px 0 rgba(162, 89, 255, 0.5)',
          },
        },
        silkLogoScanline: {
          '0%': {
            backgroundPosition: '0 0',
          },
          '100%': {
            backgroundPosition: '0 10px',
          },
        },
        silkLogoSlideIn: {
          from: {
            letterSpacing: '0.5em',
            opacity: '0',
            transform: 'translateX(-12px)',
          },
          to: {
            letterSpacing: '0.26em',
            opacity: '0.85',
            transform: 'translateX(0)',
          },
        },
        silkLogoSubtleGlow: {
          '0%, 100%': {
            filter: 'drop-shadow(0 0 8px rgba(162, 89, 255, 0.4))',
          },
          '50%': {
            filter: 'drop-shadow(0 0 12px rgba(0, 255, 240, 0.5))',
          },
        },
        silkNavShimmer: {
          '0%, 100%': { backgroundPosition: '200% 0' },
          '50%': { backgroundPosition: '-200% 0' },
        },
        silkRegexNightmaresGlitch: {
          '0%, 90%, 100%': {
            filter: 'none',
            transform: 'none',
          },
          '92%': {
            filter: 'hue-rotate(90deg)',
            transform: 'skewX(-2deg) translateX(-2px)',
          },
          '94%': {
            filter: 'hue-rotate(-90deg)',
            transform: 'skewX(1deg) translateX(1px)',
          },
          '96%': {
            filter: 'none',
            transform: 'none',
          },
          '98%': {
            filter: 'hue-rotate(45deg) saturate(1.5)',
            transform: 'skewX(-1deg)',
          },
        },
        silkShimmer: {
          '0%': { backgroundPosition: '-200% center' },
          '100%': { backgroundPosition: '200% center' },
        },
        silkSpin: {
          to: { transform: 'rotate(360deg)' },
        },
        silkStarFloat: {
          '0%, 100%': { transform: 'translateY(0) rotate(0deg)' },
          '50%': { transform: 'translateY(-2px) rotate(3deg)' },
        },
        silkStarGlow: {
          '0%, 100%': { filter: 'drop-shadow(0 0 8px rgba(0, 255, 240, 0.4))' },
          '50%': { filter: 'drop-shadow(0 0 16px rgba(162, 89, 255, 0.6))' },
        },
        silkStatusPulse: {
          '0%, 100%': {
            opacity: '1',
          },
          '50%': {
            opacity: '0.2',
          },
        },
        silkTerminalCaretBlink: {
          '0%, 100%': {
            opacity: '1',
          },
          '50%': {
            opacity: '0',
          },
        },
      },
    },
  },
})
