import { AuthScreen } from '@/components/auth-screen';

type LoginPageProps = {
  searchParams?: Promise<{ next?: string }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = searchParams ? await searchParams : {};

  return <AuthScreen mode='login' nextPath={params.next ?? null} />;
}
