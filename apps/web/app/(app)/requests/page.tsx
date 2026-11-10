import { Metadata } from "next";
import { RequestsView } from "./_components/requests-view";

export const metadata: Metadata = {
  title: "Access Requests",
};

export default function RequestPage() {
  return <RequestsView />;
}
