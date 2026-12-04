import { Audience } from "@/components/audience";

export default async function AudiencePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ token?: string }> }) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  return <Audience id={id} token={query.token ?? ""} />;
}
