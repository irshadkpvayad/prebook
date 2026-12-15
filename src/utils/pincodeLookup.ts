export interface PostOfficeInfo {
  name: string;
  branchType: string;
  deliveryStatus: string;
  district: string;
  division: string;
  region: string;
  block: string;
  state: string;
}

export interface PincodeLookupResponse {
  found: boolean;
  district: string;
  state: string;
  rms: string;
  place: string;
  postOffices: PostOfficeInfo[];
  message?: string;
}

interface RawPostalApiEntry {
  Status?: string;
  Message?: string;
  PostOffice?: Array<{
    Name?: string;
    BranchType?: string;
    DeliveryStatus?: string;
    District?: string;
    Division?: string;
    Region?: string;
    Block?: string;
    State?: string;
  }> | null;
}

const pincodeCache = new Map<string, PincodeLookupResponse>();

export async function lookupIndianPincode(
  rawPin: string,
  signal?: AbortSignal
): Promise<PincodeLookupResponse> {
  const cleanPin = rawPin.replace(/\D/g, '').slice(0, 6);
  if (!/^\d{6}$/.test(cleanPin)) {
    return {
      found: false,
      district: '',
      state: '',
      rms: '',
      place: '',
      postOffices: [],
      message: 'Enter a valid 6-digit PIN code',
    };
  }

  const cached = pincodeCache.get(cleanPin);
  if (cached) return cached;

  const res = await fetch(`https://api.postalpincode.in/pincode/${cleanPin}`, {
    method: 'GET',
    signal,
  });

  if (!res.ok) {
    throw new Error(`PIN lookup failed (${res.status})`);
  }

  const json = (await res.json()) as RawPostalApiEntry[];
  const first = Array.isArray(json) ? json[0] : null;
  const rawList = Array.isArray(first?.PostOffice) ? first.PostOffice : [];

  if (!first || first.Status !== 'Success' || rawList.length === 0) {
    const notFound: PincodeLookupResponse = {
      found: false,
      district: '',
      state: '',
      rms: '',
      place: '',
      postOffices: [],
      message: 'No post office found for this pincode',
    };
    pincodeCache.set(cleanPin, notFound);
    return notFound;
  }

  const postOffices: PostOfficeInfo[] = rawList.map((po) => ({
    name: String(po.Name || '').trim(),
    branchType: String(po.BranchType || '').trim(),
    deliveryStatus: String(po.DeliveryStatus || '').trim(),
    district: String(po.District || '').trim(),
    division: String(po.Division || '').trim(),
    region: String(po.Region || '').trim(),
    block: String(po.Block || '').trim(),
    state: String(po.State || '').trim(),
  }));

  const primary = postOffices[0];
  const cleanBlock =
    primary.block && primary.block.toUpperCase() !== 'NA' ? primary.block : '';
  const cleanRms =
    (primary.division && primary.division.toUpperCase() !== 'NA'
      ? primary.division
      : '') ||
    (primary.region && primary.region.toUpperCase() !== 'NA'
      ? primary.region
      : '') ||
    cleanBlock;

  const result: PincodeLookupResponse = {
    found: true,
    district: primary.district,
    state: primary.state,
    rms: cleanRms,
    place: cleanBlock || primary.name,
    postOffices,
  };

  pincodeCache.set(cleanPin, result);
  return result;
}
