from integrations.crm_client import CRMClient
from integrations.fetcher import LeadFetcher


def main():
    client = CRMClient.from_settings()

    print("Fetching leads table...")
    table = client.fetch_leads_table(page=1, quantity=5)
    print("Table response keys:", list(table.keys()) if isinstance(table, dict) else type(table))

    fetcher = LeadFetcher(client)
    leads = fetcher.fetch_leads()
    print(f"Leads fetched: {len(leads)}")

    if leads:
        lead_id = (
            leads[0].get("sf_id")
            or leads[0].get("id")
            or leads[0].get("_id")
        )
        if lead_id:
            print(f"Fetching single lead: {lead_id}")
            detail = client.fetch_lead(str(lead_id))
            print("Single lead response keys:", list(detail.keys()) if isinstance(detail, dict) else type(detail))


if __name__ == "__main__":
    main()
