-- Issues #53 and #41: the company email domain and an optional local DNS server are settings, not constants.
ALTER TABLE "Organisation" ADD COLUMN "emailDomain" TEXT,
ADD COLUMN "dnsServer" TEXT;
