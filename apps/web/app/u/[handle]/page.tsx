import type { Metadata } from 'next';
import { fetchPublicProfileServer } from '../../../lib/portal-server';
import PublicProfileClient from './PublicProfileClient';

interface PublicProfilePageProps {
  params: Promise<{ handle: string }>;
}

export async function generateMetadata({ params }: PublicProfilePageProps): Promise<Metadata> {
  const { handle: rawHandle } = await params;
  const handle = decodeURIComponent(rawHandle ?? '');
  const profile = await fetchPublicProfileServer(handle);

  if (!profile) {
    return {
      title: handle ? `@${handle} — Security Researcher Profile` : 'Security Researcher Profile',
      description:
        'Public web security portfolio and verifiable credentials on Try2AT Web Security Academy.',
      openGraph: {
        title: handle ? `@${handle} · Try2AT Web Security Academy` : 'Try2AT Researcher Profile',
        description:
          'Hands-on web security labs solved, ELO rating, and verifiable learning path certificates.',
        type: 'profile',
      },
    };
  }

  const title = `${profile.name} (@${profile.handle}) · ${profile.league} League`;
  const description = `${profile.solvedCount} of ${profile.totalLiveLabs} live security labs solved · ${profile.xp.toLocaleString()} XP · ${profile.elo} ELO · ${profile.certificates.length} verified certificate${profile.certificates.length === 1 ? '' : 's'} on Try2AT Web Security Academy.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'profile',
    },
  };
}

export default async function PublicResearcherProfilePage({ params }: PublicProfilePageProps) {
  const { handle: rawHandle } = await params;
  const handle = decodeURIComponent(rawHandle ?? '');
  const initialProfile = await fetchPublicProfileServer(handle);
  return <PublicProfileClient handle={handle} initialProfile={initialProfile} />;
}
