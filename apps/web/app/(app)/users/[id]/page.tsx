import type { Metadata } from "next";
import EditUser from "../_components/edit-user";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return {
    title: `Edit User #${decodeURIComponent(id)}`,
  };
}

export default function EditUserPage() {
  return <EditUser />;
}
