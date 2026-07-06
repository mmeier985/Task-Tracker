import { AuthCallbackClient } from "@/components/auth-callback-client";

type SearchParams = {
  code?: string | string[];
  next?: string | string[];
};

function pickFirst(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0];
  }

  return value;
}

export default async function AuthCallbackPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const resolvedSearchParams = await searchParams;
  const code = pickFirst(resolvedSearchParams.code);
  const nextPath = pickFirst(resolvedSearchParams.next) ?? "/";

  return (
    <main className="app-shell centered-shell">
      <AuthCallbackClient code={code} nextPath={nextPath} />
    </main>
  );
}
