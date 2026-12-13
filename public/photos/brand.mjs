export const relayPattern = /^https:\/\/[a-z0-9]{20}\.supabase\.co\/functions\/v1\/santa-photo-requests$/;

export function invitation(info) {
  if (!Number.isInteger(info.year) || info.year < 1900 || info.year > 2200) throw new Error('Invalid Christmas year');
  const owner = info.ownerName && info.ownerName !== 'A Santa Books family' ? info.ownerName : 'the organizer';
  const named = owner !== 'the organizer';
  return {
    owner,
    title: `Christmas ${info.year}`,
    intro: named ? `${owner} is collecting photos for a Christmas book.` : 'You’ve been invited to share photos for a Christmas book.',
    consent: `${named ? owner : 'The organizer'} will receive a copy of each photo to keep and use in their Christmas book.`,
  };
}
