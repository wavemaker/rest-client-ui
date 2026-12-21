import axios, { AxiosError, AxiosRequestConfig } from "axios";
import { isSmileRequest, normalizeSmileResponse, prepareSmileRequest } from "./smile.utils";

export default async function Apicall(config: AxiosRequestConfig) {
  // application/x-jackson-smile: encode the body when the request Content-Type is Smile
  if (isSmileRequest(config)) prepareSmileRequest(config);
  const response = await axios
    .request(config)
    .then((res) => {
      // decodes only when the response Content-Type is Smile, otherwise returned unmodified
      return normalizeSmileResponse(res);
    })
    .catch((err: AxiosError) => {
      normalizeSmileResponse(err.response);
      return err;
    });
  return response;
}

export async function getProviderList(url: string) {
  const configProvider = {
    url: url,
    method: "GET",
    headers: {
      'Content-Type': 'application/json',
    },
    withCredentials: true
  };
  const response: any = await Apicall(configProvider);
  if (response.status === 200) {
    return response
  } else {
    console.error("Received an unexpected response:", response);
  }
}
