import { redirect } from 'next/navigation';

/**
 * The legacy RFQ workflow has been retired in favour of sourcing inquiries.
 * Keep this URL working by sending users to the replacement flow instead of
 * presenting an RFQ screen whose API calls all return 404/410.
 */
export default function RfqsPage() {
  redirect('/workspace/inquiries');
}
