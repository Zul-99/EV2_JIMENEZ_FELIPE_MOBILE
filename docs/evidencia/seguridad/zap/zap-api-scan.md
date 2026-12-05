# ZAP Scanning Report

ZAP by [Checkmarx](https://checkmarx.com/).


## Summary of Alerts

| Risk Level | Number of Alerts |
| --- | --- |
| High | 0 |
| Medium | 0 |
| Low | 0 |
| Informational | 3 |




## Insights

| Level | Reason | Site | Description | Statistic |
| --- | --- | --- | --- | --- |
| Medium | Exceeded High | http://host.docker.internal:3100 | Percentage of responses with status code 4xx | 98 % |
| Info | Informational | http://host.docker.internal:3100 | Percentage of responses with status code 2xx | 1 % |
| Info | Informational | http://host.docker.internal:3100 | Percentage of endpoints with content type application/json | 100 % |
| Info | Informational | http://host.docker.internal:3100 | Percentage of endpoints with method DELETE | 11 % |
| Info | Informational | http://host.docker.internal:3100 | Percentage of endpoints with method GET | 38 % |
| Info | Informational | http://host.docker.internal:3100 | Percentage of endpoints with method POST | 44 % |
| Info | Informational | http://host.docker.internal:3100 | Percentage of endpoints with method PUT | 5 % |
| Info | Informational | http://host.docker.internal:3100 | Count of total endpoints | 34    |







## Alerts

| Name | Risk Level | Number of Instances |
| --- | --- | --- |
| A Client Error response code was returned by the server | Informational | 38 |
| Authentication Request Identified | Informational | 1 |
| Non-Storable Content | Informational | Systemic |




## Alert Detail



### [ A Client Error response code was returned by the server ](https://www.zaproxy.org/docs/alerts/100000/)



##### Informational (High)

### Description

A response code of 400 was returned by the server.
This may indicate that the application is failing to handle unexpected input correctly.
Raised by the 'Alert on HTTP Response Code Error' script

* URL: http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0
  * Node Name: `http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0/
  * Node Name: `http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0/`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/users/64b7f0f0f0f0f0f0f0f0f0f0
  * Node Name: `http://host.docker.internal:3100/users/64b7f0f0f0f0f0f0f0f0f0f0`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `403`
  * Other Info: ``
* URL: http://host.docker.internal:3100/users/64b7f0f0f0f0f0f0f0f0f0f0/
  * Node Name: `http://host.docker.internal:3100/users/64b7f0f0f0f0f0f0f0f0f0f0/`
  * Method: `DELETE`
  * Parameter: ``
  * Attack: ``
  * Evidence: `403`
  * Other Info: ``
* URL: http://host.docker.internal:3100
  * Node Name: `http://host.docker.internal:3100`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/
  * Node Name: `http://host.docker.internal:3100/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/8176065100833489192
  * Node Name: `http://host.docker.internal:3100/8176065100833489192`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth
  * Node Name: `http://host.docker.internal:3100/auth`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/
  * Node Name: `http://host.docker.internal:3100/auth/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/3052426920801544451
  * Node Name: `http://host.docker.internal:3100/auth/3052426920801544451`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/actuator/health
  * Node Name: `http://host.docker.internal:3100/auth/actuator/health`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks%3Fsince=http%253A%252F%252Fwww.google.com%252F
  * Node Name: `http://host.docker.internal:3100/tasks (since)`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/7124916492806844957
  * Node Name: `http://host.docker.internal:3100/tasks/7124916492806844957`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/users
  * Node Name: `http://host.docker.internal:3100/users`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `403`
  * Other Info: ``
* URL: http://host.docker.internal:3100/users/
  * Node Name: `http://host.docker.internal:3100/users/`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `403`
  * Other Info: ``
* URL: http://host.docker.internal:3100/users/6236104760250573198
  * Node Name: `http://host.docker.internal:3100/users/6236104760250573198`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/login
  * Node Name: `http://host.docker.internal:3100/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `401`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/login
  * Node Name: `http://host.docker.internal:3100/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/login/
  * Node Name: `http://host.docker.internal:3100/auth/login/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/register
  * Node Name: `http://host.docker.internal:3100/auth/register ()({nombre,email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/register
  * Node Name: `http://host.docker.internal:3100/auth/register ()({nombre,email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/register/
  * Node Name: `http://host.docker.internal:3100/auth/register/ ()({nombre,email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3100/computeMetadata/v1/
  * Node Name: `http://host.docker.internal:3100/computeMetadata/v1/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/latest/meta-data/
  * Node Name: `http://host.docker.internal:3100/latest/meta-data/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/metadata/instance
  * Node Name: `http://host.docker.internal:3100/metadata/instance ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/metadata/v1
  * Node Name: `http://host.docker.internal:3100/metadata/v1 ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/opc/v1/instance/
  * Node Name: `http://host.docker.internal:3100/opc/v1/instance/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/opc/v2/instance/
  * Node Name: `http://host.docker.internal:3100/opc/v2/instance/ ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/openstack/latest/meta_data.json
  * Node Name: `http://host.docker.internal:3100/openstack/latest/meta_data.json ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks
  * Node Name: `http://host.docker.internal:3100/tasks ()({title,description,prioridad,completada,clientId,ubicacion:{latitude,longitude,accuracy}})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks
  * Node Name: `http://host.docker.internal:3100/tasks ()({title,description,prioridad,completada,clientId,ubicacion:{latitude,longitude,accuracy}})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `409`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/
  * Node Name: `http://host.docker.internal:3100/tasks/ ()({title,description,prioridad,completada,clientId,ubicacion:{latitude,longitude,accuracy}})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `409`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/import
  * Node Name: `http://host.docker.internal:3100/tasks/import ()({userId,limite})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/import
  * Node Name: `http://host.docker.internal:3100/tasks/import ()({userId,limite})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/import/
  * Node Name: `http://host.docker.internal:3100/tasks/import/ ()({userId,limite})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `429`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0
  * Node Name: `http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0 ()({title,description,prioridad,completada,clientId,ubicacion:{latitude,longitude,accuracy}})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `400`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0
  * Node Name: `http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0 ()({title,description,prioridad,completada,clientId,ubicacion:{latitude,longitude,accuracy}})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0/
  * Node Name: `http://host.docker.internal:3100/tasks/64b7f0f0f0f0f0f0f0f0f0f0/ ()({title,description,prioridad,completada,clientId,ubicacion:{latitude,longitude,accuracy}})`
  * Method: `PUT`
  * Parameter: ``
  * Attack: ``
  * Evidence: `404`
  * Other Info: ``


Instances: 38

### Solution



### Reference



#### CWE Id: [ 388 ](https://cwe.mitre.org/data/definitions/388.html)


#### WASC Id: 20

#### Source ID: 4

### [ Authentication Request Identified ](https://www.zaproxy.org/docs/alerts/10111/)



##### Informational (High)

### Description

The given request has been identified as an authentication request. The 'Other Info' field contains a set of key=value lines which identify any relevant fields. If the request is in a context which has an Authentication Method set to "Auto-Detect" then this rule will change the authentication to match the request identified.

* URL: http://host.docker.internal:3100/auth/login
  * Node Name: `http://host.docker.internal:3100/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: `email`
  * Attack: ``
  * Evidence: `password`
  * Other Info: `userParam=email
userValue=zaproxy@example.com
passwordParam=password`


Instances: 1

### Solution

This is an informational alert rather than a vulnerability and so there is nothing to fix.

### Reference


* [ https://www.zaproxy.org/docs/desktop/addons/authentication-helper/auth-req-id/ ](https://www.zaproxy.org/docs/desktop/addons/authentication-helper/auth-req-id/)



#### Source ID: 3

### [ Non-Storable Content ](https://www.zaproxy.org/docs/alerts/10049/)



##### Informational (Medium)

### Description

The response contents are not storable by caching components such as proxy servers. If the response does not contain sensitive, personal or user-specific information, it may benefit from being stored and cached, to improve performance.

* URL: http://host.docker.internal:3100/auth/me
  * Node Name: `http://host.docker.internal:3100/auth/me`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `authorization:`
  * Other Info: ``
* URL: http://host.docker.internal:3100/health
  * Node Name: `http://host.docker.internal:3100/health`
  * Method: `GET`
  * Parameter: ``
  * Attack: ``
  * Evidence: `authorization:`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/login
  * Node Name: `http://host.docker.internal:3100/auth/login ()({email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `authorization:`
  * Other Info: ``
* URL: http://host.docker.internal:3100/auth/register
  * Node Name: `http://host.docker.internal:3100/auth/register ()({nombre,email,password})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `authorization:`
  * Other Info: ``
* URL: http://host.docker.internal:3100/tasks/import
  * Node Name: `http://host.docker.internal:3100/tasks/import ()({userId,limite})`
  * Method: `POST`
  * Parameter: ``
  * Attack: ``
  * Evidence: `authorization:`
  * Other Info: ``

Instances: Systemic


### Solution

The content may be marked as storable by ensuring that the following conditions are satisfied:
The request method must be understood by the cache and defined as being cacheable ("GET", "HEAD", and "POST" are currently defined as cacheable)
The response status code must be understood by the cache (one of the 1XX, 2XX, 3XX, 4XX, or 5XX response classes are generally understood)
The "no-store" cache directive must not appear in the request or response header fields
For caching by "shared" caches such as "proxy" caches, the "private" response directive must not appear in the response
For caching by "shared" caches such as "proxy" caches, the "Authorization" header field must not appear in the request, unless the response explicitly allows it (using one of the "must-revalidate", "public", or "s-maxage" Cache-Control response directives)
In addition to the conditions above, at least one of the following conditions must also be satisfied by the response:
It must contain an "Expires" header field
It must contain a "max-age" response directive
For "shared" caches such as "proxy" caches, it must contain a "s-maxage" response directive
It must contain a "Cache Control Extension" that allows it to be cached
It must have a status code that is defined as cacheable by default (200, 203, 204, 206, 300, 301, 404, 405, 410, 414, 501).

### Reference


* [ https://datatracker.ietf.org/doc/html/rfc7234 ](https://datatracker.ietf.org/doc/html/rfc7234)
* [ https://datatracker.ietf.org/doc/html/rfc7231 ](https://datatracker.ietf.org/doc/html/rfc7231)
* [ https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html ](https://www.w3.org/Protocols/rfc2616/rfc2616-sec13.html)


#### CWE Id: [ 524 ](https://cwe.mitre.org/data/definitions/524.html)


#### WASC Id: 13

#### Source ID: 3


