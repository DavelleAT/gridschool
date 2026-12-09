// Send feedback: the Gridschool feedback form, with "Where were you?" filled in (the live app's feedbackUrl,
// js/screens.js). Only the place goes along, never progress.
export const FEEDBACK_FORM =
  'https://docs.google.com/forms/d/e/1FAIpQLScVneF-C8BpZHcnEYGkV7kSb5VNGIO1JN8nLvPHqJM3uJ0p-g/viewform';

export const feedbackUrl = (place: string): string =>
  FEEDBACK_FORM + '?usp=pp_url&entry.682176688=' + encodeURIComponent(place);
