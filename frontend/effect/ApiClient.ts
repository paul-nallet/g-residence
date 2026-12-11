import { Context, Layer } from 'effect'
import type { HttpClient } from 'effect/http'
import { HttpApiClient } from 'effect/http-api'

import { Api } from '../../src/api/Api.ts'

export interface ApiClientOptions {
  readonly baseUrl: string
  readonly transformClient: (client: HttpClient.HttpClient) => HttpClient.HttpClient
}

export class ApiClient extends Context.Service<ApiClient, HttpApiClient.ForApi<typeof Api>>()('gresidence/ApiClient') {
  static readonly layer = (options: ApiClientOptions) => Layer.effect(ApiClient, HttpApiClient.make(Api, options))
}

export const residenceKeys = ['residence']
