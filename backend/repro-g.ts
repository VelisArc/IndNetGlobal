import { Repository } from 'typeorm';

class PublicInquiry {}

async function f(organization_id: string) {
  const repo = null as unknown as Repository<PublicInquiry>;
  const qb = repo.createQueryBuilder('inquiry');
  qb.where('(inquiry.buyer_organization_id = :organization_id OR inquiry.seller_organization_id = :organization_id)', { organization_id });
}