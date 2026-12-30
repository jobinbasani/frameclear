# Frameclear design system

## Design thesis
A private, practical video-preparation workspace. The file and the next action lead; the interface stays quiet around them.

## Tokens
- Ground: #f5f7f5; surface: #ffffff; ink: #172923; secondary text: #556660.
- Primary: #174a3c; hover: #103c30; selected: #e8f0ea; border: #dce4de.
- Typography: platform system sans; title 2rem desktop, 1.8rem mobile; section 1rem; body 0.95rem; supporting labels 0.75–0.84rem.
- Corners: 14px workspace panels, 10–12px controls, 8px compact actions.
- Motion: 170–200ms for selection and status; reduced-motion support.

## Layout
One workspace with two columns: source and settings, then output. Mobile collapses in the same task order. No navigation or sidebars.

## Components and states
File selection, native video preview, exclusive quality choice, split toggle, primary conversion action, progress and cancel, result list, share/download, ZIP download, and actionable failure messages. Native sharing is checked at time of use. No sample media is loaded automatically.

## Accessibility
Visible focus, semantic buttons and input, pressed state and native checkbox, progress status, descriptive names, no color-only selection, and keyboard access.
