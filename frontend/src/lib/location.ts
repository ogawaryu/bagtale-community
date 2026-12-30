/** Where a slide is (the backend looks it up from the pin). */
export type SlideLocation = { country?: string | null; countryCode?: string | null; region?: string | null; city?: string | null }

/** "Tailândia › Banguecoque": country, state and city, each once (a city-state isn't repeated). */
export function locationParts(location: SlideLocation): string[] {
  const parts: string[] = []
  for (const part of [location.country, location.region, location.city]) if (part && !parts.includes(part)) parts.push(part)
  return parts
}
